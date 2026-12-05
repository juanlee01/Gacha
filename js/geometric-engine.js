'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GachaLuck = root.GachaLuck || {};
    root.GachaLuck.GeometricEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  /**
   * Blue Archive (2026 Renewal Recruitment Stack System):
   * - Independent trial rate `baseRate` (0.7%) on regular pulls.
   * - At total stack 100: guaranteed 3★ with 50% featured rate.
   * - At total stack 200: 100% guaranteed featured student.
   * - Supports carryover `initialStack` in [0, 199].
   * @param {{ baseRate: number, halfPityPull: number, halfPityRate: number, hardPityPull: number }} config
   * @param {{ initialStack?: number }} [options]
   */
  function buildBlueArchiveStackDistribution(config, options) {
    const opts = options || {};
    const initialStack = opts.initialStack !== undefined ? opts.initialStack : 0;

    if (!Number.isInteger(initialStack) || initialStack < 0 || initialStack >= config.hardPityPull) {
      throw new RangeError('initialStack must be an integer between 0 and hardPityPull - 1.');
    }

    const maxPulls = config.hardPityPull - initialStack;
    const pmf = new Array(maxPulls + 1).fill(0);
    const cdf = new Array(maxPulls + 1).fill(0);

    let survival = 1.0;
    let cumulative = 0;
    let expectedPulls = 0;
    let medianPulls = maxPulls;
    let medianFound = false;

    for (let k = 1; k <= maxPulls; k += 1) {
      const totalStack = initialStack + k;
      let p = config.baseRate;
      if (totalStack === config.hardPityPull) {
        p = 1.0;
      } else if (totalStack === config.halfPityPull) {
        p = config.halfPityRate;
      }

      pmf[k] = survival * p;
      survival *= (1.0 - p);

      cumulative += pmf[k];
      cdf[k] = k === maxPulls ? 1.0 : Math.min(1.0, cumulative);
      expectedPulls += k * pmf[k];

      if (!medianFound && cdf[k] >= 0.5) {
        medianPulls = k;
        medianFound = true;
      }
    }

    const milestones = [];
    const halfPityRemaining = config.halfPityPull - initialStack;
    let midSpikePull = null;
    if (halfPityRemaining >= 1 && halfPityRemaining < maxPulls) {
      midSpikePull = halfPityRemaining;
      milestones.push({
        pull: halfPityRemaining,
        label: '100스택 반천장 (' + halfPityRemaining + '회)'
      });
    }

    const hardPityProbPct = (pmf[maxPulls] * 100).toFixed(2);
    const halfPityNote = halfPityRemaining >= 1 && halfPityRemaining < maxPulls
      ? '100스택 성공 ' + (pmf[halfPityRemaining] * 100).toFixed(2) + '%'
      : '이미 100스택 구간 경과';

    return {
      kind: 'finite',
      pmf: pmf,
      cdf: cdf,
      maxPulls: maxPulls,
      chartMax: maxPulls,
      expectedPulls: expectedPulls,
      medianPulls: medianPulls,
      initialStack: initialStack,
      midSpikePull: midSpikePull,
      midSpikeLabel: '100스택 반천장',
      milestones: milestones,
      kpiMilestone: {
        label: '200스택 천장 도달률',
        value: hardPityProbPct + '%',
        note: halfPityNote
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

  /**
   * NIKKE Uncapped Pure Geometric Distribution (allows 200+ pulls freely):
   * - Independent trial rate `baseRate` (2.0% standard or 1.0% Pilgrim/Overspec).
   * - Exact analytic PMF, CDF, expectation, and median.
   * - Chart range dynamically expands when userPulls exceeds default window.
   * @param {{ baseRate: number, mileageReferencePull?: number, defaultChartMax?: number, maxAllowedPulls?: number }} config
   * @param {{ userPulls?: number }} [options]
   */
  function buildUncappedGeometricDistribution(config, options) {
    const opts = options || {};
    const rate = config.baseRate;
    const mileageRef = config.mileageReferencePull || 200;
    const defaultChartMax = config.defaultChartMax || Math.ceil(3.5 / rate);
    const maxAllowedPulls = config.maxAllowedPulls || 1000;
    const userPulls = Number.isInteger(opts.userPulls) && opts.userPulls >= 1 ? opts.userPulls : 1;

    if (rate <= 0 || rate >= 1) {
      throw new RangeError('baseRate must be strictly between 0 and 1.');
    }

    const expectedPulls = 1.0 / rate;
    const medianPulls = Math.ceil(Math.log(0.5) / Math.log(1.0 - rate));
    const missAtMileage = Math.pow(1.0 - rate, mileageRef);

    const chartMax = Math.min(
      maxAllowedPulls,
      Math.max(defaultChartMax, Math.ceil(userPulls * 1.15))
    );

    const pmf = new Array(chartMax + 1).fill(0);
    const cdf = new Array(chartMax + 1).fill(0);

    for (let k = 1; k <= chartMax; k += 1) {
      const failBefore = Math.pow(1.0 - rate, k - 1);
      pmf[k] = failBefore * rate;
      cdf[k] = 1.0 - failBefore * (1.0 - rate);
    }

    const milestones = [
      {
        pull: mileageRef,
        label: '골드 마일리지 (' + mileageRef + '회)'
      }
    ];

    return {
      kind: 'uncapped',
      pmf: pmf,
      cdf: cdf,
      maxPulls: maxAllowedPulls,
      chartMax: chartMax,
      expectedPulls: expectedPulls,
      medianPulls: medianPulls,
      initialStack: 0,
      missAtMileage: missAtMileage,
      milestones: milestones,
      kpiMilestone: {
        label: mileageRef + '회 내 미획득 확률',
        value: (missAtMileage * 100).toFixed(2) + '%',
        note: '200회 초과 순수 뽑기 지원'
      },
      getPmf: function (k) {
        if (!Number.isInteger(k) || k < 1) return 0;
        return Math.pow(1.0 - rate, k - 1) * rate;
      },
      getCdf: function (k) {
        if (!Number.isInteger(k) || k < 1) return 0;
        if (k === 1) return rate;
        return 1.0 - Math.pow(1.0 - rate, k);
      }
    };
  }

  /**
   * Capped Geometric Distribution (independent trials + hard pity / spark at N):
   * Used by Limbus Company (200 Ideality spark) and FGO (330 hard pity).
   * @param {{ baseRate: number, hardPityPull: number, hardPityLabel?: string, hardPityNote?: string }} config
   */
  function buildCappedGeometricDistribution(config) {
    const rate = config.baseRate;
    const hardPityPull = config.hardPityPull;

    if (rate <= 0 || rate >= 1) {
      throw new RangeError('baseRate must be strictly between 0 and 1.');
    }
    if (!Number.isInteger(hardPityPull) || hardPityPull < 1) {
      throw new RangeError('hardPityPull must be a positive integer.');
    }

    const pmf = new Array(hardPityPull + 1).fill(0);
    const cdf = new Array(hardPityPull + 1).fill(0);

    let survival = 1.0;
    let cumulative = 0;
    let expectedPulls = 0;
    let medianPulls = hardPityPull;
    let medianFound = false;

    for (let k = 1; k <= hardPityPull; k += 1) {
      const p = k === hardPityPull ? 1.0 : rate;
      pmf[k] = survival * p;
      survival *= (1.0 - p);

      cumulative += pmf[k];
      cdf[k] = k === hardPityPull ? 1.0 : Math.min(1.0, cumulative);
      expectedPulls += k * pmf[k];

      if (!medianFound && cdf[k] >= 0.5) {
        medianPulls = k;
        medianFound = true;
      }
    }

    const missAllBeforeSpark = Math.pow(1.0 - rate, hardPityPull);

    return {
      kind: 'finite',
      pmf: pmf,
      cdf: cdf,
      maxPulls: hardPityPull,
      chartMax: hardPityPull,
      expectedPulls: expectedPulls,
      medianPulls: medianPulls,
      initialStack: 0,
      missAtCap: missAllBeforeSpark,
      milestones: [],
      kpiMilestone: {
        label: config.hardPityLabel || (hardPityPull + '회 천장 도달률'),
        value: (pmf[hardPityPull] * 100).toFixed(2) + '%',
        note: config.hardPityNote || (hardPityPull + '회 내 미획득 ' + (missAllBeforeSpark * 100).toFixed(2) + '%')
      },
      getPmf: function (k) {
        if (!Number.isInteger(k) || k < 1 || k > hardPityPull) return 0;
        return pmf[k];
      },
      getCdf: function (k) {
        if (!Number.isInteger(k) || k < 1) return 0;
        if (k >= hardPityPull) return 1.0;
        return cdf[k];
      }
    };
  }

  return {
    buildBlueArchiveStackDistribution: buildBlueArchiveStackDistribution,
    buildUncappedGeometricDistribution: buildUncappedGeometricDistribution,
    buildCappedGeometricDistribution: buildCappedGeometricDistribution
  };
});
