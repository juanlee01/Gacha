'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GachaLuck = root.GachaLuck || {};
    root.GachaLuck.GamesData = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  /**
   * Genshin Impact 5.0+ Capturing Radiance consecutive 50/50 loss map.
   * Counter 0/1: 50%, Counter 2: 55% (aligns steady-state with official 55.00% rate), Counter 3: 100% guaranteed.
   */
  const CAPTURING_RADIANCE_RATES = Object.freeze({
    0: 0.5,
    1: 0.5,
    2: 0.55,
    3: 1.0
  });

  const WUWA_SOFT_PITY_TIERS = Object.freeze([
    Object.freeze({ start: 66, end: 70, slope: 0.04 }),
    Object.freeze({ start: 71, end: 75, slope: 0.08 }),
    Object.freeze({ start: 76, end: 79, slope: 0.10 })
  ]);

  const OTHER_GAME_IDS = Object.freeze(['wuwa', 'gfl2', 'limbus', 'fgo', 'nte', 'azur-promilia']);

  const GAMES = Object.freeze({
    hoyoverse: {
      id: 'hoyoverse',
      name: '미호요 (HoYoverse)',
      defaultBannerId: 'genshin-char',
      banners: [
        {
          id: 'genshin-char',
          label: '원신 — 캐릭터 이벤트 기원',
          shortRate: '기본 0.6% · 90천장',
          description: '74회부터 소프트 천장(+6%/회), 90회 하드 천장. 반천장 기본 50% + 별빛 포착 연속 픽뚫 보정 지원.',
          engine: 'pity',
          baseRate: 0.006,
          softPityStart: 74,
          softPitySlope: 0.06,
          hardPity: 90,
          featuredWinRate: 0.5,
          supportsCapturingRadiance: true,
          defaultPulls: 76,
          presets: [1, 10, 40, 76, 80, 155],
          assumptions: [
            '기본 5성 확률 0.6%, 74회부터 회당 +6.0% 소프트 천장, 90회 100% 하드 천장 (단일 5성 기댓값 62.30회, 종합 확률 1.605% ≈ 공식 1.60%).',
            '원신 5.0+ 별빛 포착: 직전 연속 픽뚫 0·1회 50%, 2회 55%(공식 장기 평균 55%와 정합되는 커뮤니티 추정 모델), 3회 100% 확정으로 계산합니다.',
            '기존 누적 스택을 입력하면 (기존 스택 + 이번 시도 = 총 누적 횟수)를 기준으로 전체 분포에서의 운 백분위를 계산합니다.'
          ]
        },
        {
          id: 'genshin-weapon',
          label: '원신 — 무기 이벤트 기원 (신의 궤도)',
          shortRate: '기본 0.7% · 80천장',
          description: '63회부터 소프트 천장(+7%/회), 80회 하드 천장(77회 100%). 5.0+ 신의 궤도 운명 포인트 1(목표 무기 37.5% → 실패 시 다음 확정).',
          engine: 'pity',
          baseRate: 0.007,
          softPityStart: 63,
          softPitySlope: 0.07,
          hardPity: 80,
          featuredWinRate: 0.375,
          supportsCapturingRadiance: false,
          defaultPulls: 66,
          presets: [1, 10, 30, 66, 130],
          assumptions: [
            '기본 5성 무기 확률 0.7%, 63회부터 회당 +7.0% 소프트 천장, 80회 하드 천장(77회 100% 도달, 단일 5성 기댓값 53.25회).',
            '픽업 무기 2종 75% 중 원하는 1종 획득 확률 37.5%, 실패 시 운명 포인트 1 적립으로 다음 5성 목표 무기 100% 확정 (원신 5.0+ 규칙).',
            '운명 포인트 1 보유 상태라면 시작 시 "확정 천장"을 선택해 계산하세요.'
          ]
        },
        {
          id: 'hsr-char',
          label: '붕괴: 스타레일 — 캐릭터 이벤트 워프',
          shortRate: '기본 0.6% · 실질 56.25%',
          description: '74회부터 소프트 천장(+6%/회), 90회 하드 천장. 픽뚫 풀에 픽업이 포함되는 실질 승률 56.25% 적용.',
          engine: 'pity',
          baseRate: 0.006,
          softPityStart: 74,
          softPitySlope: 0.06,
          hardPity: 90,
          featuredWinRate: 0.5625,
          supportsCapturingRadiance: false,
          defaultPulls: 76,
          presets: [1, 10, 40, 76, 80, 155],
          assumptions: [
            '기본 5성 확률 0.6%, 74회부터 회당 +6.0% 소프트 천장, 90회 하드 천장 (단일 5성 기댓값 62.30회).',
            '실질 반천장 승률 56.25% 적용: 픽뚫 50% 판정 시 추첨 풀(상시 7종 + 픽업 1종 = 8종)에 픽업이 포함되는 검증 구조(50% + 50%/8 = 56.25%) 반영.',
            '기존 누적 스택 및 확정 천장(이전 픽뚫) 상태를 조건부 확률로 정확히 반영합니다.'
          ]
        },
        {
          id: 'hsr-lc',
          label: '붕괴: 스타레일 — 광추 이벤트 워프',
          shortRate: '기본 0.8% · 실질 78.125%',
          description: '66회부터 소프트 천장(+7%/회), 80회 하드 천장. 실질 승률 78.125%(75% + 25%/8) 적용.',
          engine: 'pity',
          baseRate: 0.008,
          softPityStart: 66,
          softPitySlope: 0.07,
          hardPity: 80,
          featuredWinRate: 0.78125,
          supportsCapturingRadiance: false,
          defaultPulls: 68,
          presets: [1, 10, 35, 68, 135],
          assumptions: [
            '기본 5성 광추 확률 0.8%, 66회부터 회당 +7.0% 소프트 천장, 80회 하드 천장 (종합 확률 1.872% ≈ 공식 1.87%).',
            '실질 승률 78.125% 적용: 공식 75/25에서 픽뚫 풀(상시 7종 + 픽업 1종) 포함 구조(75% + 25%/8 = 78.125%) 반영.',
            '이전 광추 워프에서 픽뚫 상태라면 "확정 천장"을 선택해 최대 80회 기준으로 계산하세요.'
          ]
        },
        {
          id: 'zzz-agent',
          label: '젠레스 존 제로 — 독점 채널 (S급 에이전트)',
          shortRate: '기본 0.6% · 90천장',
          description: '74회부터 소프트 천장(+6%/회), 90회 하드 천장. 반천장 50/50 → 실패 시 다음 S급 확정.',
          engine: 'pity',
          baseRate: 0.006,
          softPityStart: 74,
          softPitySlope: 0.06,
          hardPity: 90,
          featuredWinRate: 0.5,
          supportsCapturingRadiance: false,
          defaultPulls: 76,
          presets: [1, 10, 40, 76, 80, 155],
          assumptions: [
            '기본 S급 확률 0.6%, 74회부터 회당 +6.0% 소프트 천장, 90회 하드 천장 (종합 확률 1.605% ≈ 공식 1.60%).',
            '첫 S급 에이전트는 50% 확률로 픽업, 비픽업 등장 시 다음 S급은 100% 픽업 확정.',
            '기존 누적 스택 및 확정 천장 상태를 반영해 정확한 이산 분포를 계산합니다.'
          ]
        },
        {
          id: 'zzz-wengine',
          label: '젠레스 존 제로 — W-엔진 채널 (S급 W-엔진)',
          shortRate: '기본 1.0% · 80천장',
          description: '65회부터 소프트 천장(+6%/회), 80회 하드 천장. 75/25 → 실패 시 다음 S급 확정.',
          engine: 'pity',
          baseRate: 0.01,
          softPityStart: 65,
          softPitySlope: 0.06,
          hardPity: 80,
          featuredWinRate: 0.75,
          supportsCapturingRadiance: false,
          defaultPulls: 67,
          presets: [1, 10, 35, 67, 132],
          assumptions: [
            '기본 S급 W-엔진 확률 1.0%, 65회부터 회당 +6.0% 소프트 천장, 80회 하드 천장 (종합 확률 2.004% ≈ 공식 2.00%).',
            '첫 S급 W-엔진은 75% 확률로 픽업, 비픽업 등장 시 다음 S급은 100% 픽업 확정.',
            '기존 누적 스택 및 확정 천장 상태를 반영해 정확한 이산 분포를 계산합니다.'
          ]
        }
      ]
    },

    'blue-archive': {
      id: 'blue-archive',
      name: '블루 아카이브',
      defaultBannerId: 'ba-pickup-stack',
      banners: [
        {
          id: 'ba-pickup-stack',
          label: '신규 모집 스택 — 픽업 모집 (통상 · 한정 · 페스 공통 0.7%)',
          shortRate: '픽업 0.7% · 100반천/200확정',
          description: '2026년 개편 모집 스택 규칙 적용. 100스택 3성 확정(50% 픽업), 200스택 픽업 100% 확정. 기존 이월 스택 입력 가능.',
          engine: 'ba-stack',
          baseRate: 0.007,
          halfPityPull: 100,
          halfPityRate: 0.5,
          hardPityPull: 200,
          defaultPulls: 90,
          presets: [1, 10, 50, 100, 150, 200],
          assumptions: [
            '일반/한정 픽업(3성 전체 3.0%)과 페스 픽업(3성 전체 6.0%) 모두 개별 목표 픽업 학생 등장 확률은 0.7%로 동일합니다.',
            '2026년 개편 신규 모집 스택 규칙: 1~99·101~199스택 매 회 0.7% 독립 시행, 100스택 도달 시 3성 확정 + 50% 픽업, 200스택 도달 시 픽업 100% 확정.',
            '0스택 시작 기준 평균 90.07회, 100스택 반천장 성공 비율 24.94%, 200스택 확정 천장 도달률 12.44%이며, 기존 이월 스택 입력 시 (기존 스택 + 이번 시도) 총 누적 횟수 기준으로 운을 평가합니다.'
          ]
        }
      ]
    },

    nikke: {
      id: 'nikke',
      name: '승리의 여신: 니케',
      defaultBannerId: 'nikke-standard',
      banners: [
        {
          id: 'nikke-standard',
          label: '일반 특수 모집 (픽업 SSR 2.0%)',
          shortRate: '픽업 2.0% · 순수 확률',
          description: 'SSR 전체 4.0% 중 픽업 2.0% 독립 시행(소프트 천장 없음). 200회 초과 횟수도 자유롭게 입력 가능합니다.',
          engine: 'nikke-geometric',
          baseRate: 0.02,
          mileageReferencePull: 200,
          defaultChartMax: 240,
          maxAllowedPulls: 1000,
          defaultPulls: 35,
          presets: [1, 10, 35, 50, 100, 200, 250],
          assumptions: [
            '일반 특수 모집 픽업 SSR 확률 2.0% (SSR 전체 4.0%), 소프트 천장 없는 순수 독립 시행 기하분포 P(X=k) = 0.98^(k-1) × 0.02 적용.',
            '기댓값 50.0회, 중앙값(상위 50%) 35회이며, 200회까지 픽업이 한 번도 나오지 않을 확률은 1.76%입니다.',
            '골드 마일리지(200장)를 아끼고 계속 뽑는 경우를 고려해 200회 초과 입력(최대 1,000회)을 제한 없이 지원하며, 차트에 200회 마일리지 기준선을 함께 표시합니다.'
          ]
        },
        {
          id: 'nikke-pilgrim',
          label: '필그림 / 오버스펙 특수 모집 (픽업 SSR 1.0%)',
          shortRate: '픽업 1.0% · 순수 확률',
          description: 'SSR 전체 4.0% 중 필그림/오버스펙 픽업 1.0% 독립 시행. 200회 초과 횟수도 자유롭게 입력 가능합니다.',
          engine: 'nikke-geometric',
          baseRate: 0.01,
          mileageReferencePull: 200,
          defaultChartMax: 320,
          maxAllowedPulls: 1000,
          defaultPulls: 70,
          presets: [1, 10, 50, 69, 100, 200, 300],
          assumptions: [
            '필그림 / 오버스펙 특수 모집 픽업 SSR 확률 1.0% (SSR 전체 4.0%), 순수 독립 시행 기하분포 P(X=k) = 0.99^(k-1) × 0.01 적용.',
            '기댓값 100.0회, 중앙값(상위 50%) 69회이며, 200회까지 픽업이 한 번도 나오지 않을 확률은 13.40%입니다.',
            '골드 마일리지를 사용하지 않고 200회를 초과해 뽑은 경우(최대 1,000회)도 정확한 누적 백분위로 계산합니다.'
          ]
        }
      ]
    },

    wuwa: {
      id: 'wuwa',
      name: '명조: 워더링 웨이브',
      shortName: '명조',
      kicker: 'WuWa',
      menuMeta: '80천장 · 무기 100% 확정',
      isOtherGame: true,
      defaultBannerId: 'wuwa-char',
      banners: [
        {
          id: 'wuwa-char',
          label: '명조 — 캐릭터 이벤트 튜닝',
          shortRate: '기본 0.8% · 80천장',
          description: '66회부터 3단계 소프트 천장, 80회 하드 천장. 반천장 50/50 → 실패 시 다음 5성 100% 확정.',
          engine: 'pity',
          baseRate: 0.008,
          softPityTiers: WUWA_SOFT_PITY_TIERS,
          hardPity: 80,
          featuredWinRate: 0.5,
          alwaysGuaranteed: false,
          supportsCapturingRadiance: false,
          defaultPulls: 68,
          presets: [1, 10, 40, 68, 80, 140],
          assumptions: [
            '기본 5성 확률 0.8%, 80회 하드 천장 (공식 종합 확률 1.8%, 커뮤니티 대규모 통계 역산 3단계 소프트 천장 모델: 66~70회 +4%/회, 71~75회 +8%/회, 76~78회 +10%/회, 79회 100% 도달).',
            '단일 5성 기댓값 54.10회(종합 1.848%), 0스택 비확정(50/50) 픽업 캐릭터 기댓값 81.15회 · 중앙값 73회입니다.',
            '시작 시 반천장/확정 천장 상태 및 기존 누적 스택(0~79회)을 조건부 확률과 합성곱으로 정확히 계산합니다.'
          ]
        },
        {
          id: 'wuwa-weapon',
          label: '명조 — 무기 이벤트 튜닝 (100% 확정)',
          shortRate: '기본 0.8% · 픽뚫 없음',
          description: '66회부터 3단계 소프트 천장, 80회 하드 천장. 픽뚫 없이 5성 무기 획득 시 100% 픽업 전용 무기 확정.',
          engine: 'pity',
          baseRate: 0.008,
          softPityTiers: WUWA_SOFT_PITY_TIERS,
          hardPity: 80,
          featuredWinRate: 1.0,
          alwaysGuaranteed: true,
          supportsCapturingRadiance: false,
          defaultPulls: 68,
          presets: [1, 10, 35, 68, 80],
          assumptions: [
            '기본 5성 무기 확률 0.8%, 80회 하드 천장 (캐릭터 튜닝과 동일한 66회 시작 3단계 소프트 천장 적용).',
            '명조 전용 무기 튜닝은 반천장(픽뚫)이 없으며, 5성 무기가 등장하면 100% 확률로 픽업 무기가 확정 지급됩니다.',
            '0스택 시작 기준 기댓값 54.10회, 중앙값 68회이며 기존 누적 스택(0~79회)을 입력해 남은 확률 분포를 계산할 수 있습니다.'
          ]
        }
      ]
    },

    gfl2: {
      id: 'gfl2',
      name: '소녀전선2: 망명',
      shortName: '소전2',
      kicker: 'GFL2',
      menuMeta: '인형 80천장 · 무기 70천장',
      isOtherGame: true,
      defaultBannerId: 'gfl2-doll',
      banners: [
        {
          id: 'gfl2-doll',
          label: '소녀전선2 — 지정 발주 (인형)',
          shortRate: '기본 0.6% · 80천장',
          description: '59회부터 소프트 천장(+4.7%/회), 80회 하드 천장. 반천장 50/50 → 실패 시 다음 정예 인형 100% 확정.',
          engine: 'pity',
          baseRate: 0.006,
          softPityStart: 59,
          softPitySlope: 0.047,
          hardPity: 80,
          featuredWinRate: 0.5,
          alwaysGuaranteed: false,
          supportsCapturingRadiance: false,
          defaultPulls: 62,
          presets: [1, 10, 35, 62, 80, 130],
          assumptions: [
            '기본 정예(5성) 인형 확률 0.6%, 58회 무획득 이후 59회부터 회당 +4.7% 소프트 천장, 80회 하드 천장 (단일 정예 기댓값 52.89회, 종합 확률 1.891% ≈ 공식 1.89%).',
            '반천장 50/50 구조이며 픽뚫 시 다음 정예 인형은 100% 픽업 확정입니다 (0스택 비확정 기댓값 79.33회 · 중앙값 67회, 최대 160회).',
            '기존 누적 스택(0~79회) 및 확정 천장 상태를 동종 배너 이월 기준으로 정확히 반영합니다.'
          ]
        },
        {
          id: 'gfl2-weapon',
          label: '소녀전선2 — 군비 강화 (무기)',
          shortRate: '기본 0.7% · 70천장',
          description: '51회부터 소프트 천장(+5.25%/회), 70회 하드 천장. 75/25 → 실패 시 다음 정예 무기 100% 확정.',
          engine: 'pity',
          baseRate: 0.007,
          softPityStart: 51,
          softPitySlope: 0.0525,
          hardPity: 70,
          featuredWinRate: 0.75,
          alwaysGuaranteed: false,
          supportsCapturingRadiance: false,
          defaultPulls: 53,
          presets: [1, 10, 30, 53, 70, 110],
          assumptions: [
            '기본 정예(5성) 무기 확률 0.7%, 50회 무획득 이후 51회부터 회당 +5.25% 소프트 천장, 70회 하드 천장 (단일 정예 무기 기댓값 45.86회, 종합 확률 2.180% ≈ 공식 2.18%).',
            '75/25 픽업 구조이며 비픽업 무기 등장 시 다음 정예 무기는 100% 픽업 확정입니다 (0스택 비확정 기댓값 57.33회 · 중앙값 55회, 최대 140회).',
            '기존 누적 스택(0~69회) 및 확정 천장 상태를 반영해 정확한 이산 분포를 계산합니다.'
          ]
        }
      ]
    },

    limbus: {
      id: 'limbus',
      name: '림버스 컴퍼니',
      shortName: '림버스',
      kicker: 'LIMBUS',
      menuMeta: '3성 1.45% · E.G.O 0.65% · 200천장',
      isOtherGame: true,
      defaultBannerId: 'limbus-000',
      banners: [
        {
          id: 'limbus-000',
          label: '림버스 컴퍼니 — 픽업 3성(000) 인격',
          shortRate: '픽업 1.45% · 200 이상 천장',
          description: '3성 전체 2.9% 중 픽업 인격 1.45% 독립 시행(소프트 천장 없음). 200회 도달 시 이상(Ideality)으로 확정 교환.',
          engine: 'capped-geometric',
          baseRate: 0.0145,
          hardPityPull: 200,
          hardPityLabel: '200회 이상 천장 도달률',
          hardPityNote: '200회 내 미획득 5.39%',
          defaultPulls: 48,
          presets: [1, 10, 30, 48, 100, 150, 200],
          assumptions: [
            '3성(000) 인격 전체 확률 2.9% 중 단일 픽업 인격 확률 1.45%(50%), 소프트 천장 없는 독립 시행 기하분포 적용.',
            '200회 추출 시 이상(Ideality) 200포인트로 픽업 대상 확정 교환 (천장 포함 기댓값 65.25회 · 중앙값 48회, 200회 미획득 확률 5.39%).',
            '10연차 10번째 슬롯의 2성(00) 이상 확정은 3성 확률(2.9%)에 영향을 주지 않으며, 이상 포인트는 배너 종료 시 이월되지 않습니다.'
          ]
        },
        {
          id: 'limbus-ego',
          label: '림버스 컴퍼니 — 픽업 E.G.O',
          shortRate: '픽업 0.65% · 200 이상 천장',
          description: 'E.G.O 전체 1.3% 중 픽업 E.G.O 0.65% 독립 시행. 200회 도달 시 이상(Ideality)으로 확정 교환.',
          engine: 'capped-geometric',
          baseRate: 0.0065,
          hardPityPull: 200,
          hardPityLabel: '200회 이상 천장 도달률',
          hardPityNote: '200회 내 미획득 27.14%',
          defaultPulls: 100,
          presets: [1, 10, 50, 100, 150, 200],
          assumptions: [
            'E.G.O 전체 확률 1.3% 중 단일 픽업 E.G.O 기본 확률 0.65%(50%), 소프트 천장 없는 독립 시행 기하분포 적용.',
            '200회 추출 시 이상(Ideality) 200포인트로 확정 교환 (천장 포함 기댓값 112.10회 · 중앙값 107회, 200회 미획득 확률 27.14%).',
            '참고: 이미 보유한 E.G.O는 풀에서 영구 제외되므로, 상시 E.G.O를 모두 보유한 계정은 실제 픽업 확률이 최대 1.3%까지 높아집니다.'
          ]
        }
      ]
    },

    fgo: {
      id: 'fgo',
      name: '페이트/그랜드 오더',
      shortName: '페그오',
      kicker: 'FGO',
      menuMeta: '단독 픽업 0.8% · 330천장(900돌)',
      isOtherGame: true,
      defaultBannerId: 'fgo-solo',
      banners: [
        {
          id: 'fgo-solo',
          label: 'FGO — 단독 픽업 5성(SSR) 서번트',
          shortRate: '픽업 0.8% · 330천장',
          description: '5성 전체 1.0% 중 단독 픽업 0.8% 독립 시행(소프트 천장 없음). 330회째(900 성정석, 10+1 보너스 포함) 1회 한정 픽업 확정.',
          engine: 'capped-geometric',
          baseRate: 0.008,
          hardPityPull: 330,
          hardPityLabel: '330회 확정 천장 도달률',
          hardPityNote: '900 성정석(10+1 포함) · 1회 한정',
          showSaintQuartz: true,
          defaultPulls: 87,
          presets: [1, 11, 55, 87, 110, 220, 330],
          assumptions: [
            '5성(SSR) 서번트 전체 확률 1.0% 중 단독 픽업 서번트 0.8%(상시 픽뚫 0.2%), 소프트 천장 없는 독립 시행 기하분포 적용.',
            '330회째 도달 시 픽업 5성 100% 확정 (천장 포함 기댓값 116.17회 · 중앙값 87회, 330천장 도달률 7.12%).',
            '10+1 보너스 규칙이 반영되어 11회 소환마다 성정석 30개(10회분)가 소모되며, 330천장은 배너당 최초 1회 획득 한정 · 비이월 규칙입니다.'
          ]
        }
      ]
    },

    nte: {
      id: 'nte',
      name: '이환 (NTE)',
      shortName: '이환',
      kicker: 'NTE',
      menuMeta: '픽뚫 없음 · 71회 보드전환 · 90천장',
      isOtherGame: true,
      defaultBannerId: 'nte-char',
      banners: [
        {
          id: 'nte-char',
          label: '이환 — 한정 캐릭터 (보드판 가챠 · 픽뚫 없음)',
          shortRate: '기본 0.99% · 픽뚫 없음',
          description: '1~70회 기본 0.99%, 71~89회 보드 전환 고정 19.59%, 90회 100% 확정. 픽뚫(50/50) 없이 S급 획득 시 100% 한정 캐릭터 확정.',
          engine: 'pity',
          baseRate: 0.0099,
          softPityFlat: { start: 71, rate: 0.1959 },
          hardPity: 90,
          featuredWinRate: 1.0,
          alwaysGuaranteed: true,
          supportsCapturingRadiance: false,
          defaultPulls: 70,
          presets: [1, 10, 40, 70, 75, 90],
          assumptions: [
            '기본 S급 확률 0.99%(1~70회), 70회 무획득 시 71~89회 보드판 전환 고정 19.59%, 90회 100% 하드 천장 (모델 종합 확률 1.880% = 공식 1.88%).',
            '픽뚫(50/50)이 없어 S급 등장 시 100% 현재 픽업 한정 캐릭터가 지급됩니다 (0스택 기댓값 53.18회 · 중앙값 70회, 90천장 도달률 약 0.79%).',
            '기존 누적 스택(0~89회)은 다음 한정 캐릭터 배너로 이월되며, 무기(아크) 가챠는 10연차 전용 세부 확률 확정 후 추가 예정입니다.'
          ]
        }
      ]
    },

    'azur-promilia': {
      id: 'azur-promilia',
      name: '아주르 프로밀리아',
      shortName: '아주르',
      kicker: 'AZUR',
      menuMeta: '픽뚫 없음 · 캐릭터 90 / 영자 80',
      isOtherGame: true,
      defaultBannerId: 'ap-char',
      banners: [
        {
          id: 'ap-char',
          label: '아주르 프로밀리아 — 운명 관측 (한정 캐릭터)',
          shortRate: '기본 0.8% · 픽뚫 없음',
          description: '71회부터 소프트 천장, 90회 하드 천장. 픽뚫(50/50) 없이 5성 등장 시 100% 픽업 캐릭터 확정.',
          engine: 'pity',
          baseRate: 0.008,
          softPityStart: 71,
          softPitySlope: 0.05,
          hardPity: 90,
          featuredWinRate: 1.0,
          alwaysGuaranteed: true,
          supportsCapturingRadiance: false,
          defaultPulls: 72,
          presets: [1, 10, 40, 71, 72, 90],
          assumptions: [
            '공식 발표 기준(2026.11.26 출시): 기본 5성 확률 0.8%, 71회부터 소프트 천장, 90회 하드 천장, 픽뚫 없는 100% 픽업 확정.',
            '소프트 천장 세부 기울기는 출시 초기 커뮤니티 데이터 역산 중으로 선형 +5.0%/회 추정 모델을 적용했습니다 (0스택 기준 기댓값 56.70회 · 중앙값 72회).',
            '동종 한정 배너 간 기존 누적 스택(0~89회) 이월을 지원하며, 동반 생물 키보는 가챠 대상에 포함되지 않습니다.'
          ]
        },
        {
          id: 'ap-equip',
          label: '아주르 프로밀리아 — 인연 관측 (한정 영자/장비)',
          shortRate: '기본 1.2% · 픽뚫 없음',
          description: '61회부터 소프트 천장, 80회 하드 천장. 픽뚫 없이 5성 등장 시 100% 픽업 영자(장비) 확정.',
          engine: 'pity',
          baseRate: 0.012,
          softPityStart: 61,
          softPitySlope: 0.05,
          hardPity: 80,
          featuredWinRate: 1.0,
          alwaysGuaranteed: true,
          supportsCapturingRadiance: false,
          defaultPulls: 58,
          presets: [1, 10, 35, 58, 61, 80],
          assumptions: [
            '공식 발표 기준: 기본 5성 확률 1.2%, 61회부터 소프트 천장, 80회 하드 천장, 픽뚫 없는 100% 픽업 영자 확정.',
            '소프트 천장 세부 기울기는 선형 +5.0%/회 추정 모델을 적용했습니다 (0스택 기준 기댓값 45.41회 · 중앙값 58회).',
            '동종 인연 관측 배너 간 기존 누적 스택(0~79회) 이월을 지원합니다.'
          ]
        }
      ]
    }
  });

  function getGame(gameId) {
    return Object.prototype.hasOwnProperty.call(GAMES, gameId) ? GAMES[gameId] : null;
  }

  function getBanner(gameId, bannerId) {
    const game = getGame(gameId);
    if (!game) return null;
    for (let i = 0; i < game.banners.length; i += 1) {
      if (game.banners[i].id === bannerId) {
        return game.banners[i];
      }
    }
    return null;
  }

  return {
    GAMES: GAMES,
    OTHER_GAME_IDS: OTHER_GAME_IDS,
    CAPTURING_RADIANCE_RATES: CAPTURING_RADIANCE_RATES,
    getGame: getGame,
    getBanner: getBanner
  };
});
