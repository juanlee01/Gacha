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

  // Regression: Failing 100-stack half-pity and winning on the next 1 pull (total 101 pulls) must NOT be lucky/mythic
  const eval101 = Statistics.evaluateLuck(dist, 101);
  assert.equal(eval101.tier.code, 'unlucky');
  assert.ok(eval101.topPercent > 75 && eval101.topPercent < 76);

  // Evaluation at pull 200 detects ceiling pity spike (not misleading "top 100%")
  const eval200 = Statistics.evaluateLuck(dist, 200);
  assert.equal(eval200.isCeilingSpike, true);
  assert.match(eval200.headline, /하위 12\.4%/);

  // Carryover stack >= 100 (e.g. 120 already accumulated -> 80 max remaining, no 100-stack left)
  const distCarry = GeometricEngine.buildBlueArchiveStackDistribution(baBanner, { initialStack: 120 });
  assert.equal(distCarry.maxPulls, 80);
  assert.equal(distCarry.milestones.length, 0);
  assert.ok(Math.abs(sumArray(distCarry.pmf) - 1.0) < 1e-9);

  // Immediate guaranteed pull (199 stack -> 1 pull left, 100% guaranteed)
  const dist199 = GeometricEngine.buildBlueArchiveStackDistribution(baBanner, { initialStack: 199 });
  const eval199 = Statistics.evaluateLuck(dist199, 1);
  assert.equal(eval199.headline, '확정 획득 (100%)');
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

test('Wuthering Waves 3-tier piecewise soft pity matches exact benchmarks for character and 100% weapon', () => {
  const wuwaChar = GamesData.getBanner('wuwa', 'wuwa-char');
  const wuwaWeapon = GamesData.getBanner('wuwa', 'wuwa-weapon');

  // Verify piecewise single-pull rates at key boundaries
  assert.equal(PityEngine.getSinglePullProbability(65, wuwaChar), 0.008);
  assert.ok(Math.abs(PityEngine.getSinglePullProbability(66, wuwaChar) - 0.048) < 1e-9);
  assert.ok(Math.abs(PityEngine.getSinglePullProbability(70, wuwaChar) - 0.208) < 1e-9);
  assert.ok(Math.abs(PityEngine.getSinglePullProbability(71, wuwaChar) - 0.288) < 1e-9);
  assert.ok(Math.abs(PityEngine.getSinglePullProbability(75, wuwaChar) - 0.608) < 1e-9);
  assert.ok(Math.abs(PityEngine.getSinglePullProbability(76, wuwaChar) - 0.708) < 1e-9);
  assert.equal(PityEngine.getSinglePullProbability(79, wuwaChar), 1.0);
  assert.equal(PityEngine.getSinglePullProbability(80, wuwaChar), 1.0);

  // Character non-guaranteed (50/50 -> max 160)
  const charDist = PityEngine.buildFeaturedDistribution(wuwaChar, { initialPity: 0, guaranteed: false });
  assert.equal(charDist.maxPulls, 160);
  assert.ok(Math.abs(sumArray(charDist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(charDist.singleCycleExpected - 54.1027) < 0.01);
  assert.ok(Math.abs(charDist.expectedPulls - 81.154) < 0.02);
  assert.equal(charDist.medianPulls, 73);

  // Weapon 100% guaranteed (no 50/50 -> max 80, pull 80 still accepted with CDF = 1)
  const weaponDist = PityEngine.buildFeaturedDistribution(wuwaWeapon, { initialPity: 0, guaranteed: false });
  assert.equal(weaponDist.maxPulls, 80);
  assert.equal(weaponDist.effectiveWinRate, 1.0);
  assert.ok(Math.abs(sumArray(weaponDist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(weaponDist.expectedPulls - 54.1027) < 0.01);
  assert.equal(weaponDist.medianPulls, 68);
  assert.equal(weaponDist.getCdf(80), 1.0);

  // Carryover initialPity = 30 on weapon -> max 50 pulls
  const weaponCarry = PityEngine.buildFeaturedDistribution(wuwaWeapon, { initialPity: 30, guaranteed: false });
  assert.equal(weaponCarry.maxPulls, 50);
  assert.ok(Math.abs(sumArray(weaponCarry.pmf) - 1.0) < 1e-9);
});

test('Girls Frontline 2 doll (80 pity, 50/50) and weapon (70 pity, 75/25) match official consolidated rates', () => {
  const gfl2Doll = GamesData.getBanner('gfl2', 'gfl2-doll');
  const gfl2Weapon = GamesData.getBanner('gfl2', 'gfl2-weapon');

  // Doll: 0.6% base, soft pity 59 (+4.7%/pull), hard 80 -> consolidated ~1.891% (official 1.89%)
  const dollDist = PityEngine.buildFeaturedDistribution(gfl2Doll, { initialPity: 0, guaranteed: false });
  assert.equal(dollDist.maxPulls, 160);
  assert.ok(Math.abs(sumArray(dollDist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(dollDist.singleCycleConsolidatedRate * 100 - 1.891) < 0.005);
  assert.ok(Math.abs(dollDist.expectedPulls - 79.33) < 0.05);
  assert.equal(dollDist.medianPulls, 67);

  // Doll guaranteed with 20 existing stacks -> max 60 pulls
  const dollGuar = PityEngine.buildFeaturedDistribution(gfl2Doll, { initialPity: 20, guaranteed: true });
  assert.equal(dollGuar.maxPulls, 60);
  assert.ok(Math.abs(sumArray(dollGuar.pmf) - 1.0) < 1e-9);

  // Weapon: 0.7% base, soft pity 51 (+5.25%/pull), hard 70, 75/25 -> consolidated ~2.180% (official 2.18%)
  const weaponDist = PityEngine.buildFeaturedDistribution(gfl2Weapon, { initialPity: 0, guaranteed: false });
  assert.equal(weaponDist.maxPulls, 140);
  assert.equal(weaponDist.effectiveWinRate, 0.75);
  assert.ok(Math.abs(sumArray(weaponDist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(weaponDist.singleCycleConsolidatedRate * 100 - 2.180) < 0.005);
  assert.equal(weaponDist.medianPulls, 55);
});

test('Limbus Company 000 Identity (1.45%) and E.G.O (0.65%) with 200 Ideality spark match benchmarks', () => {
  const limbus000 = GamesData.getBanner('limbus', 'limbus-000');
  const limbusEgo = GamesData.getBanner('limbus', 'limbus-ego');

  const dist000 = GeometricEngine.buildCappedGeometricDistribution(limbus000);
  assert.equal(dist000.maxPulls, 200);
  assert.ok(Math.abs(sumArray(dist000.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(dist000.expectedPulls - 65.25) < 0.02);
  assert.equal(dist000.medianPulls, 48);
  assert.ok(Math.abs(dist000.missAtCap * 100 - 5.39) < 0.02);

  const eval000At200 = Statistics.evaluateLuck(dist000, 200);
  assert.equal(eval000At200.isCeilingSpike, true);
  assert.match(eval000At200.headline, /하위 5\.47%/);

  const distEgo = GeometricEngine.buildCappedGeometricDistribution(limbusEgo);
  assert.equal(distEgo.maxPulls, 200);
  assert.ok(Math.abs(sumArray(distEgo.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(distEgo.expectedPulls - 112.10) < 0.02);
  assert.equal(distEgo.medianPulls, 107);
  assert.ok(Math.abs(distEgo.missAtCap * 100 - 27.14) < 0.02);

  const evalEgoAt200 = Statistics.evaluateLuck(distEgo, 200);
  assert.equal(evalEgoAt200.isCeilingSpike, true);
  assert.match(evalEgoAt200.headline, /하위 27\.3%/);
});

test('FGO solo rate-up SSR (0.8%, 330 hard pity) matches exact mathematical benchmarks', () => {
  const fgoSolo = GamesData.getBanner('fgo', 'fgo-solo');
  const dist = GeometricEngine.buildCappedGeometricDistribution(fgoSolo);

  assert.equal(dist.maxPulls, 330);
  assert.ok(Math.abs(sumArray(dist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(dist.expectedPulls - 116.17) < 0.02);
  assert.equal(dist.medianPulls, 87);
  assert.ok(Math.abs(dist.missAtCap * 100 - 7.06) < 0.02);

  const evalAt330 = Statistics.evaluateLuck(dist, 330);
  assert.equal(evalAt330.isCeilingSpike, true);
  assert.match(evalAt330.headline, /하위 7\.12%/);
});

test('Neverness to Everness (NTE) board-conversion model matches official 1.88% consolidated rate', () => {
  const nteChar = GamesData.getBanner('nte', 'nte-char');

  assert.equal(PityEngine.getSinglePullProbability(70, nteChar), 0.0099);
  assert.equal(PityEngine.getSinglePullProbability(71, nteChar), 0.1959);
  assert.equal(PityEngine.getSinglePullProbability(89, nteChar), 0.1959);
  assert.equal(PityEngine.getSinglePullProbability(90, nteChar), 1.0);

  const dist = PityEngine.buildFeaturedDistribution(nteChar, { initialPity: 0, guaranteed: false });
  assert.equal(dist.maxPulls, 90);
  assert.equal(dist.effectiveWinRate, 1.0);
  assert.ok(Math.abs(sumArray(dist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(dist.singleCycleConsolidatedRate * 100 - 1.880) < 0.002);
  assert.ok(Math.abs(dist.expectedPulls - 53.18) < 0.02);
  assert.equal(dist.medianPulls, 70);
  assert.equal(dist.milestones.length, 1);
  assert.equal(dist.milestones[0].pull, 71);

  // Carryover stack 50 -> max 40 pulls, board conversion at 21st additional pull
  const distCarry = PityEngine.buildFeaturedDistribution(nteChar, { initialPity: 50, guaranteed: false });
  assert.equal(distCarry.maxPulls, 40);
  assert.equal(distCarry.milestones[0].pull, 21);
  assert.ok(Math.abs(sumArray(distCarry.pmf) - 1.0) < 1e-9);
});

test('Azur Promilia character (90 pity, 100%) and equipment (80 pity, 100%) satisfy probability axioms', () => {
  const apChar = GamesData.getBanner('azur-promilia', 'ap-char');
  const apEquip = GamesData.getBanner('azur-promilia', 'ap-equip');

  const charDist = PityEngine.buildFeaturedDistribution(apChar, { initialPity: 0, guaranteed: false });
  assert.equal(charDist.maxPulls, 90);
  assert.equal(charDist.effectiveWinRate, 1.0);
  assert.ok(Math.abs(sumArray(charDist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(charDist.expectedPulls - 56.70) < 0.02);
  assert.equal(charDist.medianPulls, 72);

  const equipDist = PityEngine.buildFeaturedDistribution(apEquip, { initialPity: 0, guaranteed: false });
  assert.equal(equipDist.maxPulls, 80);
  assert.equal(equipDist.effectiveWinRate, 1.0);
  assert.ok(Math.abs(sumArray(equipDist.pmf) - 1.0) < 1e-9);
  assert.ok(Math.abs(equipDist.expectedPulls - 45.41) < 0.02);
  assert.equal(equipDist.medianPulls, 58);

  const equipCarry = PityEngine.buildFeaturedDistribution(apEquip, { initialPity: 20, guaranteed: false });
  assert.equal(equipCarry.maxPulls, 60);
  assert.ok(Math.abs(sumArray(equipCarry.pmf) - 1.0) < 1e-9);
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
