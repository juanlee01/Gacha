'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GachaLuck = root.GachaLuck || {};
    root.GachaLuck.Statistics = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  /**
   * Formats a percentage value (0..100) cleanly with adaptive precision.
   * @param {number} pct
   * @returns {string}
   */
  function formatPercent(pct) {
    if (pct <= 0) return '0%';
    if (pct >= 100) return '100%';
    if (pct < 0.01) return '< 0.01%';
    if (pct < 0.1) return pct.toFixed(3) + '%';
    if (pct < 10) return pct.toFixed(2) + '%';
    return pct.toFixed(1) + '%';
  }

  /**
   * Determines luck tier badge and human-readable commentary.
   */
  function classifyTier(topPercent, bottomPercent, isCeilingSpike, isMidSpike, isGuaranteedNext) {
    if (isGuaranteedNext) {
      return {
        code: 'average',
        className: 'tier-good',
        label: '100% 확정 획득',
        message: '남은 천장이 1회여서 이번 시도에 목표를 100% 확정으로 획득하는 상태입니다.'
      };
    }
    if (isCeilingSpike) {
      return {
        code: 'pity',
        className: 'tier-pity',
        label: '확정 천장 구간',
        message: '최대 천장에 도달했습니다. 전체 유저 중 하위 ' + formatPercent(bottomPercent) + '에 해당하는 천장 구간입니다.'
      };
    }
    if (isMidSpike) {
      return {
        code: 'average',
        className: 'tier-good',
        label: '100스택 반천장 성공',
        message: '100스택 반천장(50%)에 정확히 성공한 구간입니다. 전체 유저의 ' + formatPercent(topPercent - (100 - bottomPercent)) + '가 이 지점에 몰립니다.'
      };
    }
    const EPS = 1e-9;
    if (topPercent <= 1 + EPS) {
      return {
        code: 'mythic',
        className: 'tier-mythic',
        label: '신의 축복 · 최상위 1%',
        message: '극도로 드문 초비틱입니다. 100명 중 1명꼴의 행운을 잡았습니다.'
      };
    }
    if (topPercent <= 10 + EPS) {
      return {
        code: 'great',
        className: 'tier-great',
        label: '초비틱 · 상위 10%',
        message: '매우 적은 시도 횟수로 목표를 획득한 뛰어난 운입니다.'
      };
    }
    if (topPercent <= 30 + EPS) {
      return {
        code: 'good',
        className: 'tier-good',
        label: '행운 · 상위권',
        message: '평균보다 훨씬 유리하게 뽑은 기분 좋은 결과입니다.'
      };
    }
    if (topPercent <= 65 + EPS) {
      return {
        code: 'average',
        className: 'tier-average',
        label: '평균권',
        message: '전체 유저 분포의 한가운데에 해당하는 무난한 결과입니다.'
      };
    }
    if (topPercent <= 90 + EPS) {
      return {
        code: 'unlucky',
        className: 'tier-unlucky',
        label: '불운 · 하위권',
        message: '평균보다 많은 재화가 소모된 아쉬운 결과입니다.'
      };
    }
    return {
      code: 'pity',
      className: 'tier-pity',
      label: '극악 운 · 최하위 10%',
      message: '거의 끝자락까지 끌려간 매우 힘든 가챠였습니다.'
    };
  }

  /**
   * Evaluates user's pull count against a computed exact probability distribution.
   * @param {object} distribution Output from PityEngine or GeometricEngine
   * @param {number} userPulls 1-based positive integer pulls used
   */
  function evaluateLuck(distribution, userPulls) {
    if (!Number.isInteger(userPulls) || userPulls < 1 || userPulls > distribution.maxPulls) {
      throw new RangeError('userPulls must be an integer between 1 and ' + distribution.maxPulls + '.');
    }

    const cdfAtK = distribution.getCdf(userPulls);
    const sameRatio = distribution.getPmf(userPulls);
    const luckierRatio = userPulls === 1 ? 0 : Math.max(0, distribution.getCdf(userPulls - 1));
    const unluckierRatio = Math.max(0, 1.0 - cdfAtK);

    const topPercent = Math.min(100, Math.max(0, cdfAtK * 100));
    const bottomPercent = Math.min(100, Math.max(0, (1.0 - luckierRatio) * 100));
    const luckierPercent = luckierRatio * 100;
    const samePercent = sameRatio * 100;
    const unluckierPercent = unluckierRatio * 100;

    // Detect explicit discrete pity spikes (100% immediate guarantee, ceiling hard pity, or banner-defined mid-pity)
    const isGuaranteedNext = sameRatio >= 1.0 - 1e-6;
    const isCeilingSpike = !isGuaranteedNext && sameRatio >= 0.03 && unluckierRatio < 1e-6;
    const isMidSpike = !isGuaranteedNext && Boolean(
      distribution.midSpikePull !== null &&
      distribution.midSpikePull !== undefined &&
      userPulls === distribution.midSpikePull
    );

    let headline;
    let sameLegendLabel = '같은 횟수';

    if (isGuaranteedNext) {
      headline = '확정 획득 (100%)';
      sameLegendLabel = '확정 획득';
    } else if (isCeilingSpike) {
      headline = '하위 ' + formatPercent(samePercent) + ' (천장)';
      sameLegendLabel = '천장 구간 (동일)';
    } else if (isMidSpike) {
      headline = '상위 ' + formatPercent(luckierPercent) + ' ~ ' + formatPercent(topPercent);
      sameLegendLabel = distribution.midSpikeLabel || '반천장 구간';
    } else if (topPercent > 99.99) {
      headline = '하위 ' + formatPercent(bottomPercent);
    } else {
      headline = '상위 ' + formatPercent(topPercent);
    }

    const tier = classifyTier(topPercent, bottomPercent, isCeilingSpike, isMidSpike, isGuaranteedNext);

    return {
      userPulls: userPulls,
      luckierRatio: luckierRatio,
      sameRatio: sameRatio,
      unluckierRatio: unluckierRatio,
      luckierPercent: luckierPercent,
      samePercent: samePercent,
      unluckierPercent: unluckierPercent,
      topPercent: topPercent,
      bottomPercent: bottomPercent,
      expectedPulls: distribution.expectedPulls,
      medianPulls: distribution.medianPulls,
      diffFromExpected: userPulls - distribution.expectedPulls,
      diffFromMedian: userPulls - distribution.medianPulls,
      isCeilingSpike: isCeilingSpike,
      isMidSpike: isMidSpike,
      headline: headline,
      sameLegendLabel: sameLegendLabel,
      tier: tier
    };
  }

  return {
    formatPercent: formatPercent,
    evaluateLuck: evaluateLuck
  };
});
