'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const PityEngine = require('../js/pity-engine.js');
const GeometricEngine = require('../js/geometric-engine.js');
const Statistics = require('../js/statistics.js');
const GamesData = require('../js/games-data.js');

function sumArray(arr) {
  let total = 0;
  for (let i = 0; i < arr.length; i += 1) {
    total += arr[i];
  }
  return total;
}

test('HoYoverse banners satisfy probability axioms and match official consolidated rates', () => {
  const hoyoBanners = GamesData.GAMES.hoyoverse.banners;
  for (const banner of hoyoBanners) {
    const dist = PityEngine.buildFeaturedDistribution(banner, {
      initialPity: 0,
      guaranteed: false
    });

    const pmfSum = sumArray(dist.pmf);
    assert.ok(Math.abs(pmfSum - 1.0) < 1e-9, `${banner.id} PMF sum should be 1, got ${pmfSum}`);
    assert.equal(dist.cdf[dist.maxPulls], 1.0);

    for (let k = 1; k <= dist.maxPulls; k += 1) {
      assert.ok(dist.pmf[k] >= 0, `${banner.id} pmf[${k}] must be >= 0`);
      assert.ok(dist.cdf[k] >= dist.cdf[k - 1] - 1e-12, `${banner.id} CDF must be monotonic`);
    }
  }

  // Genshin character expected values & consolidated rate (~1.605% vs official 1.60%)
  const genshinChar = GamesData.getBanner('hoyoverse', 'genshin-char');
  const genshinDist = PityEngine.buildFeaturedDistribution(genshinChar, { initialPity: 0, guaranteed: false });
  assert.ok(Math.abs(genshinDist.singleCycleExpected - 62.2973) < 0.01);
  assert.ok(Math.abs(genshinDist.expectedPulls - 93.446) < 0.02);

  // HSR character effective 56.25% win rate reduces expected pulls vs 50/50
  const hsrChar = GamesData.getBanner('hoyoverse', 'hsr-char');
  const hsrCharDist = PityEngine.buildFeaturedDistribution(hsrChar, { initialPity: 0, guaranteed: false });
  assert.ok(Math.abs(hsrCharDist.expectedPulls - 62.2973 * 1.4375) < 0.02);

  // HSR Light Cone consolidated rate ~1.872% (official 1.87%)
  const hsrLc = GamesData.getBanner('hoyoverse', 'hsr-lc');
  const hsrLcDist = PityEngine.buildFeaturedDistribution(hsrLc, { initialPity: 0, guaranteed: false });
  assert.ok(Math.abs(hsrLcDist.singleCycleConsolidatedRate * 100 - 1.8723) < 0.01);

  // ZZZ W-Engine consolidated rate ~2.004% (official 2.00%)
  const zzzW = GamesData.getBanner('hoyoverse', 'zzz-wengine');
  const zzzWDist = PityEngine.buildFeaturedDistribution(zzzW, { initialPity: 0, guaranteed: false });
  assert.ok(Math.abs(zzzWDist.singleCycleConsolidatedRate * 100 - 2.0043) < 0.01);
});

test('HoYoverse initial pity, guaranteed mode, and Capturing Radiance streak work accurately', () => {
  const genshinChar = GamesData.getBanner('hoyoverse', 'genshin-char');

  // Guaranteed with 40 existing pity -> max 50 pulls remaining
  const guarDist = PityEngine.buildFeaturedDistribution(genshinChar, {
    initialPity: 40,
    guaranteed: true
  });
  assert.equal(guarDist.maxPulls, 50);
  assert.ok(Math.abs(sumArray(guarDist.pmf) - 1.0) < 1e-9);
  assert.equal(guarDist.getPmf(1), 0.006); // Pull 41 is still base 0.6%
  assert.ok(guarDist.getPmf(34) > 0.04); // Pull 74 is soft pity (6.6% conditional)

  // Non-guaranteed with 40 existing pity -> max 50 + 90 = 140 pulls
  const nonGuarDist = PityEngine.buildFeaturedDistribution(genshinChar, {
    initialPity: 40,
    guaranteed: false
  });
  assert.equal(nonGuarDist.maxPulls, 140);
  assert.ok(Math.abs(sumArray(nonGuarDist.pmf) - 1.0) < 1e-9);

  // Capturing Radiance 3 consecutive losses -> 100% win rate -> max 90 pulls (same as guaranteed)
  const radiance3Dist = PityEngine.buildFeaturedDistribution(genshinChar, {
    initialPity: 0,
    guaranteed: false,
    winRateOverride: GamesData.CAPTURING_RADIANCE_RATES[3]
  });
  assert.equal(radiance3Dist.maxPulls, 90);
  assert.equal(radiance3Dist.effectiveWinRate, 1.0);
  assert.ok(Math.abs(sumArray(radiance3Dist.pmf) - 1.0) < 1e-9);

  // Regression: HoYoverse soft-pity peak at pull 76 must NOT trigger Blue Archive 100-stack mid-spike copy
  const evalRad3At76 = Statistics.evaluateLuck(radiance3Dist, 76);
  assert.equal(evalRad3At76.isMidSpike, false);
  assert.equal(evalRad3At76.sameLegendLabel, '같은 횟수');
  assert.doesNotMatch(evalRad3At76.tier.label, /100스택/);

  // Capturing Radiance 2 consecutive losses -> 55% win rate -> lower expected pulls than 50%
  const radiance2Dist = PityEngine.buildFeaturedDistribution(genshinChar, {
    initialPity: 0,
    guaranteed: false,
    winRateOverride: GamesData.CAPTURING_RADIANCE_RATES[2]
  });
  assert.equal(radiance2Dist.maxPulls, 180);
  assert.ok(Math.abs(radiance2Dist.expectedPulls - 62.2973 * 1.45) < 0.02);
});

test('Blue Archive 2026 Renewal 100/200 Recruitment Stack matches exact mathematical benchmarks', () => {
  const baBanner = GamesData.getBanner('blue-archive', 'ba-pickup-stack');
  const dist = GeometricEngine.buildBlueArchiveStackDistribution(baBanner, { initialStack: 0 });

  assert.equal(dist.maxPulls, 200);
  assert.ok(Math.abs(sumArray(dist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(dist.expectedPulls - 90.07) < 0.02);
  assert.ok(Math.abs(dist.getPmf(100) * 100 - 24.94) < 0.02);
  assert.ok(Math.abs(dist.getPmf(200) * 100 - 12.44) < 0.02);

  // Evaluation at pull 100 detects mid-distribution 100-stack spike
  const eval100 = Statistics.evaluateLuck(dist, 100);
  assert.equal(eval100.isMidSpike, true);
  assert.ok(Math.abs((eval100.luckierRatio + eval100.sameRatio + eval100.unluckierRatio) - 1.0) < 1e-9);

  // Evaluation at pull 200 detects ceiling pity spike (not misleading "top 100%")
  const eval200 = Statistics.evaluateLuck(dist, 200);
  assert.equal(eval200.isCeilingSpike, true);
  assert.match(eval200.headline, /하위 12\.4%/);

  // Carryover stack >= 100 (e.g. 120 already accumulated -> 80 max remaining, no 100-stack left)
  const distCarry = GeometricEngine.buildBlueArchiveStackDistribution(baBanner, { initialStack: 120 });
  assert.equal(distCarry.maxPulls, 80);
  assert.equal(distCarry.milestones.length, 0);
  assert.ok(Math.abs(sumArray(distCarry.pmf) - 1.0) < 1e-9);
});

test('NIKKE uncapped geometric distribution supports 200+ pulls and matches exact benchmarks', () => {
  const stdBanner = GamesData.getBanner('nikke', 'nikke-standard');
  const stdDist = GeometricEngine.buildUncappedGeometricDistribution(stdBanner, { userPulls: 250 });

  assert.equal(stdDist.expectedPulls, 50);
  assert.equal(stdDist.medianPulls, 35);
  assert.ok(Math.abs(stdDist.missAtMileage * 100 - 1.76) < 0.01);
  assert.ok(stdDist.chartMax >= 250, 'Chart range should dynamically extend past 250 pulls');

  const eval250 = Statistics.evaluateLuck(stdDist, 250);
  assert.ok(Math.abs((eval250.luckierRatio + eval250.sameRatio + eval250.unluckierRatio) - 1.0) < 1e-9);
  assert.ok(eval250.bottomPercent < 0.7 && eval250.bottomPercent > 0.6);

  const pilgrimBanner = GamesData.getBanner('nikke', 'nikke-pilgrim');
  const pilgrimDist = GeometricEngine.buildUncappedGeometricDistribution(pilgrimBanner, { userPulls: 300 });
  assert.equal(pilgrimDist.expectedPulls, 100);
  assert.equal(pilgrimDist.medianPulls, 69);
  assert.ok(Math.abs(pilgrimDist.missAtMileage * 100 - 13.40) < 0.01);

  const eval1 = Statistics.evaluateLuck(pilgrimDist, 1);
  assert.equal(eval1.luckierRatio, 0);
  assert.ok(Math.abs(eval1.topPercent - 1.0) < 1e-9);
  assert.equal(eval1.tier.code, 'mythic');
});

test('Input validation throws RangeError on invalid bounds', () => {
  const genshinChar = GamesData.getBanner('hoyoverse', 'genshin-char');
  assert.throws(() => PityEngine.buildFeaturedDistribution(genshinChar, { initialPity: -1 }), RangeError);
  assert.throws(() => PityEngine.buildFeaturedDistribution(genshinChar, { initialPity: 90 }), RangeError);

  const dist = PityEngine.buildFeaturedDistribution(genshinChar, { initialPity: 0, guaranteed: true });
  assert.throws(() => Statistics.evaluateLuck(dist, 0), RangeError);
  assert.throws(() => Statistics.evaluateLuck(dist, 91), RangeError);
  assert.throws(() => Statistics.evaluateLuck(dist, 1.5), RangeError);
});
