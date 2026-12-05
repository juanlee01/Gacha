'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GachaLuck = root.GachaLuck || {};
    root.GachaLuck.PityEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  /**
   * Returns single-pull probability for the given 1-based pity counter.
   * Supports both single-slope soft pity (HoYoverse) and multi-tier piecewise
   * soft pity (Wuthering Waves).
   * @param {number} pityIndex 1-based pull number since last 5★/S-rank
   * @param {{ baseRate: number, softPityStart?: number, softPitySlope?: number, softPityTiers?: Array<{start:number,end:number,slope:number}>, hardPity: number }} config
   * @returns {number}
   */
  function getSinglePullProbability(pityIndex, config) {
    if (!Number.isInteger(pityIndex) || pityIndex < 1) {
      throw new RangeError('pityIndex must be a positive integer.');
    }
    if (pityIndex >= config.hardPity) {
      return 1.0;
    }

    if (Array.isArray(config.softPityTiers) && config.softPityTiers.length > 0) {
      let rate = config.baseRate;
      for (let i = 0; i < config.softPityTiers.length; i += 1) {
        const tier = config.softPityTiers[i];
        if (pityIndex < tier.start) {
          break;
        }
        const steps = Math.min(pityIndex, tier.end) - tier.start + 1;
        rate += tier.slope * steps;
      }
      return rate >= 1.0 ? 1.0 : rate;
    }

    if (config.softPityFlat) {
      if (pityIndex < config.softPityFlat.start) {
        return config.baseRate;
      }
      return config.softPityFlat.rate >= 1.0 ? 1.0 : config.softPityFlat.rate;
    }

    if (pityIndex < config.softPityStart) {
      return config.baseRate;
    }
    const ramped = config.baseRate + config.softPitySlope * (pityIndex - config.softPityStart + 1);
    return ramped >= 1.0 ? 1.0 : ramped;
  }

  /**
   * Computes exact PMF for a single 5★/S-rank cycle starting from initialPity.
   * Returned array is 1-indexed (index 0 is 0).
   * @param {{ baseRate: number, softPityStart: number, softPitySlope: number, hardPity: number }} config
   * @param {number} initialPity
   * @returns {number[]}
   */
  function buildSingleCyclePmf(config, initialPity) {
    if (!Number.isInteger(initialPity) || initialPity < 0 || initialPity >= config.hardPity) {
      throw new RangeError('initialPity must be an integer between 0 and hardPity - 1.');
    }

    const remaining = config.hardPity - initialPity;
    const pmf = new Array(remaining + 1).fill(0);
    let survival = 1.0;

    for (let k = 1; k <= remaining; k += 1) {
      const pityIndex = initialPity + k;
      const p = getSinglePullProbability(pityIndex, config);
      pmf[k] = survival * p;
      survival *= (1.0 - p);
    }

    return pmf;
  }

  /**
   * Computes exact featured acquisition distribution (PMF & CDF) using
   * conditional soft/hard pity and discrete convolution for 2-stage guarantee.
   * @param {{ baseRate: number, softPityStart: number, softPitySlope: number, hardPity: number, featuredWinRate: number }} config
   * @param {{ initialPity?: number, guaranteed?: boolean, winRateOverride?: number|null }} [options]
   */
  function buildFeaturedDistribution(config, options) {
    const opts = options || {};
    const initialPity = opts.initialPity !== undefined ? opts.initialPity : 0;
    const guaranteed = Boolean(opts.guaranteed);
    const rawWinRate = opts.winRateOverride !== undefined && opts.winRateOverride !== null
      ? opts.winRateOverride
      : config.featuredWinRate;
    const effectiveWinRate = guaranteed ? 1.0 : rawWinRate;

    if (effectiveWinRate <= 0 || effectiveWinRate > 1) {
      throw new RangeError('effectiveWinRate must be in (0, 1].');
    }

    const q1 = buildSingleCyclePmf(config, initialPity);
    const firstCycleMax = q1.length - 1;

    let pmf;
    let maxPulls;

    if (effectiveWinRate >= 1.0) {
      pmf = q1.slice();
      maxPulls = firstCycleMax;
    } else {
      const q0 = buildSingleCyclePmf(config, 0);
      const secondCycleMax = q0.length - 1;
      maxPulls = firstCycleMax + secondCycleMax;
      pmf = new Array(maxPulls + 1).fill(0);
      const loseRate = 1.0 - effectiveWinRate;

      for (let k = 1; k <= firstCycleMax; k += 1) {
        pmf[k] += effectiveWinRate * q1[k];
      }

      for (let j = 1; j <= firstCycleMax; j += 1) {
        const q1j = q1[j];
        if (q1j === 0) continue;
        const factor = loseRate * q1j;
        for (let m = 1; m <= secondCycleMax; m += 1) {
          pmf[j + m] += factor * q0[m];
        }
      }
    }

    const cdf = new Array(maxPulls + 1).fill(0);
    let cumulative = 0;
    let expectedPulls = 0;
    let medianPulls = maxPulls;
    let medianFound = false;

    for (let k = 1; k <= maxPulls; k += 1) {
      cumulative += pmf[k];
      cdf[k] = k === maxPulls ? 1.0 : Math.min(1.0, cumulative);
      expectedPulls += k * pmf[k];
      if (!medianFound && cdf[k] >= 0.5) {
        medianPulls = k;
        medianFound = true;
      }
    }

    // Reference milestone markers for chart
    const milestones = [];
    if (!guaranteed && effectiveWinRate < 1.0) {
      milestones.push({
        pull: firstCycleMax,
        label: '1차 천장 (' + firstCycleMax + '회)'
      });
    } else if (config.softPityFlat && config.softPityFlat.start > initialPity) {
      const boardPull = config.softPityFlat.start - initialPity;
      if (boardPull >= 1 && boardPull < maxPulls) {
        milestones.push({
          pull: boardPull,
          label: '보드 전환 (' + boardPull + '회)'
        });
      }
    }

    const singleCycleNoPity = buildSingleCyclePmf(config, 0);
    let singleCycleExp = 0;
    for (let i = 1; i < singleCycleNoPity.length; i += 1) {
      singleCycleExp += i * singleCycleNoPity[i];
    }

    return {
      kind: 'finite',
      pmf: pmf,
      cdf: cdf,
      maxPulls: maxPulls,
      chartMax: maxPulls,
      expectedPulls: expectedPulls,
      medianPulls: medianPulls,
      effectiveWinRate: effectiveWinRate,
      initialStack: initialPity,
      singleCycleExpected: singleCycleExp,
      singleCycleConsolidatedRate: 1 / singleCycleExp,
      milestones: milestones,
      kpiMilestone: {
        label: effectiveWinRate >= 1.0 ? '확정 최대 천장' : '반천장 성공 확률',
        value: effectiveWinRate >= 1.0
          ? maxPulls + '회'
          : (effectiveWinRate * 100).toFixed(2).replace(/\.00$/, '') + '%',
        note: effectiveWinRate >= 1.0
          ? '남은 천장 기준 최대 ' + maxPulls + '회'
          : '픽뚫 시 최대 ' + maxPulls + '회 확정'
      },
      getPmf: function (k) {
        if (!Number.isInteger(k) || k < 1 || k > maxPulls) return 0;
        return pmf[k];
      },
      getCdf: function (k) {
        if (!Number.isInteger(k) || k < 1) return 0;
        if (k >= maxPulls) return 1.0;
        return cdf[k];
      }
    };
  }

  return {
    getSinglePullProbability: getSinglePullProbability,
    buildSingleCyclePmf: buildSingleCyclePmf,
    buildFeaturedDistribution: buildFeaturedDistribution
  };
});
