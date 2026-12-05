'use strict';

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GachaLuck = root.GachaLuck || {};
    root.GachaLuck.Chart = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i += 1) {
        el.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return el;
  }

  /**
   * Renders the 3-way horizontal breakdown bar using SVG (no inline styles).
   * @param {HTMLElement} container
   * @param {{ luckierRatio: number, sameRatio: number, unluckierRatio: number }} evaluation
   */
  function renderBreakdownBar(container, evaluation) {
    const width = 600;
    const height = 16;
    const svg = svgEl('svg', {
      viewBox: '0 0 ' + width + ' ' + height,
      preserveAspectRatio: 'none',
      class: 'breakdown-bar-svg',
      role: 'img',
      'aria-label': '더 운 좋음, 동일 횟수, 더 운 나쁨 비율 막대'
    });

    // Ensure the user's "same" slice has a minimum visible 3px marker when > 0
    const minSameW = evaluation.sameRatio > 0 ? 4 : 0;
    let sameW = Math.max(minSameW, evaluation.sameRatio * width);
    const remainingW = Math.max(0, width - sameW);
    const otherTotal = evaluation.luckierRatio + evaluation.unluckierRatio;
    const luckierW = otherTotal > 0 ? (evaluation.luckierRatio / otherTotal) * remainingW : 0;
    const unluckierW = Math.max(0, width - luckierW - sameW);

    if (luckierW > 0) {
      svg.appendChild(svgEl('rect', {
        x: 0,
        y: 0,
        width: luckierW.toFixed(2),
        height: height,
        class: 'chart-bar-luckier'
      }));
    }

    if (sameW > 0) {
      svg.appendChild(svgEl('rect', {
        x: luckierW.toFixed(2),
        y: 0,
        width: sameW.toFixed(2),
        height: height,
        class: 'chart-bar-user'
      }));
    }

    if (unluckierW > 0) {
      svg.appendChild(svgEl('rect', {
        x: (luckierW + sameW).toFixed(2),
        y: 0,
        width: unluckierW.toFixed(2),
        height: height,
        class: 'chart-bar-unluckier'
      }));
    }

    container.replaceChildren(svg);
  }

  /**
   * Computes clean x-axis tick values between 1 and maxX.
   */
  function computeXTicks(maxX) {
    const targetTicks = 6;
    const rawStep = maxX / targetTicks;
    const niceSteps = [5, 10, 15, 20, 25, 30, 40, 50, 100, 200];
    let step = niceSteps[niceSteps.length - 1];
    for (let i = 0; i < niceSteps.length; i += 1) {
      if (niceSteps[i] >= rawStep) {
        step = niceSteps[i];
        break;
      }
    }

    const ticks = [1];
    for (let v = step; v < maxX; v += step) {
      if (maxX - v >= step * 0.35) {
        ticks.push(v);
      }
    }
    if (ticks[ticks.length - 1] !== maxX) {
      ticks.push(maxX);
    }
    return ticks;
  }

  /**
   * Renders interactive PMF or CDF SVG chart with user marker, shading,
   * mean/median/milestone reference lines, and hover crosshair.
   * @param {HTMLElement} container
   * @param {object} params
   */
  function renderDistributionChart(container, params) {
    const distribution = params.distribution;
    const userPulls = params.userPulls;
    const mode = params.mode === 'cdf' ? 'cdf' : 'pmf';
    const onHover = params.onHover;

    const chartMax = distribution.chartMax;
    const viewW = 720;
    const viewH = 216;
    const padL = 50;
    const padR = 18;
    const padT = 28;
    const padB = 28;
    const plotW = viewW - padL - padR;
    const plotH = viewH - padT - padB;

    const svg = svgEl('svg', {
      viewBox: '0 0 ' + viewW + ' ' + viewH,
      class: 'dist-svg',
      role: 'img',
      'aria-label': mode === 'cdf' ? '누적 획득 확률 분포 그래프' : '시도 횟수별 획득 확률 분포 그래프'
    });

    // Determine Y-axis maximum
    let maxY = 1.0;
    if (mode === 'pmf') {
      maxY = 0;
      for (let k = 1; k <= chartMax; k += 1) {
        const val = distribution.pmf[k] || 0;
        if (val > maxY) maxY = val;
      }
      maxY = maxY > 0 ? maxY * 1.14 : 0.05;
    }

    function xForPull(k) {
      if (chartMax <= 1) return padL + plotW / 2;
      return padL + ((k - 1) / (chartMax - 1)) * plotW;
    }

    function yForValue(v) {
      const clamped = Math.max(0, Math.min(maxY, v));
      return padT + plotH - (clamped / maxY) * plotH;
    }

    // Horizontal gridlines & Y-axis labels
    const yTickCount = 4;
    for (let i = 0; i <= yTickCount; i += 1) {
      const ratio = i / yTickCount;
      const val = maxY * ratio;
      const y = yForValue(val);

      svg.appendChild(svgEl('line', {
        x1: padL,
        y1: y.toFixed(2),
        x2: padL + plotW,
        y2: y.toFixed(2),
        class: i === 0 ? 'chart-axis-line' : 'chart-grid-line'
      }));

      const label = svgEl('text', {
        x: padL - 8,
        y: (y + 4).toFixed(2),
        'text-anchor': 'end',
        class: 'chart-axis-text'
      });
      const pctVal = val * 100;
      label.textContent = mode === 'cdf'
        ? Math.round(pctVal) + '%'
        : (pctVal >= 10 ? pctVal.toFixed(0) : pctVal >= 1 ? pctVal.toFixed(1) : pctVal.toFixed(2)) + '%';
      svg.appendChild(label);
    }

    // X-axis ticks & labels
    const xTicks = computeXTicks(chartMax);
    for (let i = 0; i < xTicks.length; i += 1) {
      const tickPull = xTicks[i];
      const x = xForPull(tickPull);
      svg.appendChild(svgEl('line', {
        x1: x.toFixed(2),
        y1: padT + plotH,
        x2: x.toFixed(2),
        y2: padT + plotH + 5,
        class: 'chart-axis-line'
      }));
      const txt = svgEl('text', {
        x: x.toFixed(2),
        y: padT + plotH + 20,
        'text-anchor': 'middle',
        class: 'chart-axis-text'
      });
      txt.textContent = tickPull + '회';
      svg.appendChild(txt);
    }

    // Plot series
    const baselineY = padT + plotH;

    if (mode === 'pmf') {
      if (chartMax <= 220) {
        const slotW = plotW / Math.max(1, chartMax);
        const barW = Math.max(1.4, slotW * 0.78);
        for (let k = 1; k <= chartMax; k += 1) {
          const val = distribution.pmf[k] || 0;
          if (val <= 0) continue;
          const rawH = (val / maxY) * plotH;
          const barH = Math.max(1.5, rawH);
          const xCenter = xForPull(k);
          const cls = k < userPulls
            ? 'chart-bar-luckier'
            : k === userPulls
              ? 'chart-bar-user'
              : 'chart-bar-unluckier';

          svg.appendChild(svgEl('rect', {
            x: (xCenter - barW / 2).toFixed(2),
            y: (baselineY - barH).toFixed(2),
            width: barW.toFixed(2),
            height: barH.toFixed(2),
            rx: barW > 3 ? '1' : '0',
            class: cls
          }));
        }
      } else {
        // High pull-count smooth filled area split at userPulls
        const clampedUser = Math.min(chartMax, Math.max(1, userPulls));
        const leftPts = ['M ' + xForPull(1).toFixed(2) + ' ' + baselineY.toFixed(2)];
        for (let k = 1; k <= clampedUser; k += 1) {
          leftPts.push('L ' + xForPull(k).toFixed(2) + ' ' + yForValue(distribution.pmf[k] || 0).toFixed(2));
        }
        leftPts.push('L ' + xForPull(clampedUser).toFixed(2) + ' ' + baselineY.toFixed(2) + ' Z');
        svg.appendChild(svgEl('path', { d: leftPts.join(' '), class: 'chart-area-luckier' }));

        if (clampedUser < chartMax) {
          const rightPts = ['M ' + xForPull(clampedUser).toFixed(2) + ' ' + baselineY.toFixed(2)];
          for (let k = clampedUser; k <= chartMax; k += 1) {
            rightPts.push('L ' + xForPull(k).toFixed(2) + ' ' + yForValue(distribution.pmf[k] || 0).toFixed(2));
          }
          rightPts.push('L ' + xForPull(chartMax).toFixed(2) + ' ' + baselineY.toFixed(2) + ' Z');
          svg.appendChild(svgEl('path', { d: rightPts.join(' '), class: 'chart-area-unluckier' }));
        }

        const curvePts = [];
        for (let k = 1; k <= chartMax; k += 1) {
          const cmd = k === 1 ? 'M ' : 'L ';
          curvePts.push(cmd + xForPull(k).toFixed(2) + ' ' + yForValue(distribution.pmf[k] || 0).toFixed(2));
        }
        svg.appendChild(svgEl('path', { d: curvePts.join(' '), class: 'chart-curve-line' }));
      }
    } else {
      // CDF View: shaded left/right regions + crisp cumulative curve
      const clampedUser = Math.min(chartMax, Math.max(1, userPulls));

      const leftPts = ['M ' + xForPull(1).toFixed(2) + ' ' + baselineY.toFixed(2)];
      for (let k = 1; k <= clampedUser; k += 1) {
        leftPts.push('L ' + xForPull(k).toFixed(2) + ' ' + yForValue(distribution.cdf[k] || 0).toFixed(2));
      }
      leftPts.push('L ' + xForPull(clampedUser).toFixed(2) + ' ' + baselineY.toFixed(2) + ' Z');
      svg.appendChild(svgEl('path', { d: leftPts.join(' '), class: 'chart-area-luckier' }));

      if (clampedUser < chartMax) {
        const rightPts = ['M ' + xForPull(clampedUser).toFixed(2) + ' ' + baselineY.toFixed(2)];
        for (let k = clampedUser; k <= chartMax; k += 1) {
          rightPts.push('L ' + xForPull(k).toFixed(2) + ' ' + yForValue(distribution.cdf[k] || 0).toFixed(2));
        }
        rightPts.push('L ' + xForPull(chartMax).toFixed(2) + ' ' + baselineY.toFixed(2) + ' Z');
        svg.appendChild(svgEl('path', { d: rightPts.join(' '), class: 'chart-area-unluckier' }));
      }

      const curvePts = [];
      for (let k = 1; k <= chartMax; k += 1) {
        const cmd = k === 1 ? 'M ' : 'L ';
        curvePts.push(cmd + xForPull(k).toFixed(2) + ' ' + yForValue(distribution.cdf[k] || 0).toFixed(2));
      }
      svg.appendChild(svgEl('path', { d: curvePts.join(' '), class: 'chart-curve-line' }));
    }

    // Milestone reference lines (e.g. 1st Pity, 100-stack, 200-mileage)
    if (Array.isArray(distribution.milestones)) {
      for (let i = 0; i < distribution.milestones.length; i += 1) {
        const ms = distribution.milestones[i];
        if (ms.pull >= 1 && ms.pull <= chartMax) {
          const mx = xForPull(ms.pull);
          svg.appendChild(svgEl('line', {
            x1: mx.toFixed(2),
            y1: padT,
            x2: mx.toFixed(2),
            y2: baselineY,
            class: 'chart-ref-milestone'
          }));

          const labelW = Math.max(76, ms.label.length * 7.2 + 14);
          const labelH = 18;
          const placeLeft = mx > padL + plotW * 0.72;
          const boxX = placeLeft
            ? Math.max(padL + 4, mx - labelW - 6)
            : Math.min(padL + plotW - labelW - 4, mx + 6);
          const boxY = padT + 4 + i * 22;

          svg.appendChild(svgEl('rect', {
            x: boxX.toFixed(2),
            y: boxY.toFixed(2),
            width: labelW.toFixed(2),
            height: labelH,
            rx: '4',
            class: 'chart-ref-badge-bg'
          }));

          const mLabel = svgEl('text', {
            x: (boxX + labelW / 2).toFixed(2),
            y: (boxY + 12.5).toFixed(2),
            'text-anchor': 'middle',
            class: 'chart-ref-label chart-ref-label-milestone'
          });
          mLabel.textContent = ms.label;
          svg.appendChild(mLabel);
        }
      }
    }

    // Mean & Median reference lines
    if (distribution.expectedPulls >= 1 && distribution.expectedPulls <= chartMax) {
      const meanX = xForPull(distribution.expectedPulls);
      svg.appendChild(svgEl('line', {
        x1: meanX.toFixed(2),
        y1: padT,
        x2: meanX.toFixed(2),
        y2: baselineY,
        class: 'chart-ref-mean'
      }));
    }

    if (distribution.medianPulls >= 1 && distribution.medianPulls <= chartMax) {
      const medX = xForPull(distribution.medianPulls);
      svg.appendChild(svgEl('line', {
        x1: medX.toFixed(2),
        y1: padT,
        x2: medX.toFixed(2),
        y2: baselineY,
        class: 'chart-ref-median'
      }));
    }

    // User position vertical line, point, and floating pill badge
    const clampedUser = Math.min(chartMax, Math.max(1, userPulls));
    const userX = xForPull(clampedUser);
    const userVal = mode === 'cdf'
      ? distribution.getCdf(clampedUser)
      : distribution.getPmf(clampedUser);
    const userY = yForValue(userVal);

    svg.appendChild(svgEl('line', {
      x1: userX.toFixed(2),
      y1: padT - 4,
      x2: userX.toFixed(2),
      y2: baselineY,
      class: 'chart-user-line'
    }));

    svg.appendChild(svgEl('circle', {
      cx: userX.toFixed(2),
      cy: userY.toFixed(2),
      r: '5',
      class: 'chart-user-dot'
    }));

    const pillLabelText = '내 위치 ' + userPulls + '회';
    const pillW = Math.max(76, pillLabelText.length * 7.6 + 16);
    const pillH = 20;
    const pillX = Math.max(padL, Math.min(padL + plotW - pillW, userX - pillW / 2));
    const pillY = 6;

    svg.appendChild(svgEl('rect', {
      x: pillX.toFixed(2),
      y: pillY,
      width: pillW.toFixed(2),
      height: pillH,
      rx: '10',
      class: 'chart-user-pill-bg'
    }));

    const pillText = svgEl('text', {
      x: (pillX + pillW / 2).toFixed(2),
      y: pillY + 14,
      'text-anchor': 'middle',
      class: 'chart-user-pill-text'
    });
    pillText.textContent = pillLabelText;
    svg.appendChild(pillText);

    // Interactive hover elements (hidden until pointer moves over chart)
    const hoverLine = svgEl('line', {
      x1: padL,
      y1: padT,
      x2: padL,
      y2: baselineY,
      class: 'chart-hover-line is-hidden'
    });
    const hoverDot = svgEl('circle', {
      cx: padL,
      cy: baselineY,
      r: '4',
      class: 'chart-hover-dot is-hidden'
    });
    svg.appendChild(hoverLine);
    svg.appendChild(hoverDot);

    const overlay = svgEl('rect', {
      x: padL,
      y: padT,
      width: plotW,
      height: plotH,
      class: 'chart-overlay'
    });

    function handlePointer(evt) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((evt.clientX - rect.left) / rect.width) * viewW;
      const ratio = Math.max(0, Math.min(1, (svgX - padL) / plotW));
      const hoverPull = Math.max(1, Math.min(chartMax, Math.round(1 + ratio * (chartMax - 1))));
      const hx = xForPull(hoverPull);
      const hVal = mode === 'cdf'
        ? distribution.getCdf(hoverPull)
        : distribution.getPmf(hoverPull);
      const hy = yForValue(hVal);

      hoverLine.setAttribute('x1', hx.toFixed(2));
      hoverLine.setAttribute('x2', hx.toFixed(2));
      hoverLine.classList.remove('is-hidden');

      hoverDot.setAttribute('cx', hx.toFixed(2));
      hoverDot.setAttribute('cy', hy.toFixed(2));
      hoverDot.classList.remove('is-hidden');

      if (typeof onHover === 'function') {
        onHover(hoverPull, distribution.getPmf(hoverPull), distribution.getCdf(hoverPull));
      }
    }

    function clearPointer() {
      hoverLine.classList.add('is-hidden');
      hoverDot.classList.add('is-hidden');
      if (typeof onHover === 'function') {
        onHover(null, 0, 0);
      }
    }

    overlay.addEventListener('pointermove', handlePointer);
    overlay.addEventListener('pointerleave', clearPointer);
    svg.appendChild(overlay);

    container.replaceChildren(svg);
  }

  return {
    renderBreakdownBar: renderBreakdownBar,
    renderDistributionChart: renderDistributionChart
  };
});
