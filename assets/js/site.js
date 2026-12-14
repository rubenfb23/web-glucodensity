/* Glucodensity site: synthetic illustrative figures + scroll-reveal. No dependencies. */
(function () {
  "use strict";

  const svgNamespace = "http://www.w3.org/2000/svg";
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* Translated figure labels, injected by the layout from _data/i18n/<lang>.yml */
  const translatedStrings = window.GD_STRINGS || {};
  function label(key, fallback) { return translatedStrings[key] || fallback; }
  document.documentElement.classList.remove("no-js");

  /* ---------- Small helpers ---------- */

  function createSeededRandom(seed) {
    let state = seed >>> 0;
    return function nextRandom() {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGaussianSampler(nextRandom) {
    return function sampleStandardNormal() {
      const uniformA = Math.max(nextRandom(), 1e-9);
      const uniformB = nextRandom();
      return Math.sqrt(-2 * Math.log(uniformA)) * Math.cos(2 * Math.PI * uniformB);
    };
  }

  function gaussianDensity(value, mean, standardDeviation) {
    const standardized = (value - mean) / standardDeviation;
    return Math.exp(-0.5 * standardized * standardized) / (standardDeviation * Math.sqrt(2 * Math.PI));
  }

  function kernelDensityEstimate(samples, evaluationPoints, bandwidth) {
    return evaluationPoints.map(function (point) {
      let densitySum = 0;
      for (const sample of samples) densitySum += gaussianDensity(point, sample, bandwidth);
      return densitySum / samples.length;
    });
  }

  function pointsToPath(points) {
    return points.map(function (point, index) {
      return (index === 0 ? "M" : "L") + point[0].toFixed(1) + " " + point[1].toFixed(1);
    }).join("");
  }

  function addElement(parent, tagName, attributes, textContent) {
    const element = document.createElementNS(svgNamespace, tagName);
    for (const name in attributes) element.setAttribute(name, attributes[name]);
    if (textContent) element.textContent = textContent;
    parent.appendChild(element);
    return element;
  }

  function addDrawnLine(parent, points, inkClass, delayClass, extraAttributes) {
    return addElement(parent, "path", Object.assign({
      d: pointsToPath(points),
      class: "fig-line draw " + inkClass + (delayClass ? " " + delayClass : ""),
      pathLength: "1"
    }, extraAttributes || {}));
  }

  function linearRange(start, end, count) {
    const values = [];
    for (let index = 0; index < count; index++) values.push(start + (end - start) * index / (count - 1));
    return values;
  }

  /* Synthetic CGM-like trace: smooth meal responses plus noise, in mg/dL. */
  function simulateGlucoseTrace(seed, sampleCount, baseline, mealAmplitude, noiseLevel) {
    const nextRandom = createSeededRandom(seed);
    const sampleNormal = createGaussianSampler(nextRandom);
    const mealTimes = [0.12, 0.33, 0.55, 0.8].map(function (time) { return time + (nextRandom() - 0.5) * 0.06; });
    const glucoseValues = [];
    let slowDrift = 0;
    for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
      const timeFraction = sampleIndex / (sampleCount - 1);
      let mealEffect = 0;
      for (const mealTime of mealTimes) {
        const timeSinceMeal = timeFraction - mealTime;
        if (timeSinceMeal > 0) mealEffect += mealAmplitude * (timeSinceMeal / 0.045) * Math.exp(1 - timeSinceMeal / 0.045);
      }
      slowDrift = 0.92 * slowDrift + noiseLevel * sampleNormal();
      glucoseValues.push(baseline + mealEffect + slowDrift);
    }
    return glucoseValues;
  }

  /* ---------- Figure library (viewBox 320 x 180) ---------- */

  const figureWidth = 320;
  const figureHeight = 180;
  const plotLeft = 14;
  const plotRight = 306;
  const plotTop = 12;
  const plotBottom = 150;

  function drawAxes(svg, xLabel) {
    addElement(svg, "path", { d: "M" + plotLeft + " " + plotTop + "V" + plotBottom + "H" + plotRight, class: "fig-axis" });
    if (xLabel) addElement(svg, "text", { x: plotLeft, y: 170, class: "fig-label" }, xLabel);
  }

  function scaleToPlot(values, minimum, maximum) {
    return values.map(function (value, index) {
      const x = plotLeft + 4 + (plotRight - plotLeft - 8) * index / (values.length - 1);
      const y = plotBottom - 6 - (plotBottom - plotTop - 16) * (value - minimum) / (maximum - minimum);
      return [x, y];
    });
  }

  const figureRenderers = {
    trace: function (svg) {
      drawAxes(svg, label("time", "Time"));
      const glucoseValues = simulateGlucoseTrace(7, 140, 115, 45, 6);
      addDrawnLine(svg, scaleToPlot(glucoseValues, 70, 230), "ink-navy");
    },

    densities: function (svg) {
      drawAxes(svg, label("measurement_value", "Measurement value"));
      const grid = linearRange(0, 1, 120);
      const curveSpecs = [[0.32, 0.1, "ink-navy", ""], [0.5, 0.15, "ink-slate", "d2"], [0.66, 0.08, "ink-accent", "d3"]];
      for (const [mean, spread, inkClass, delayClass] of curveSpecs) {
        const heights = grid.map(function (point) { return gaussianDensity(point, mean, spread) * spread; });
        addDrawnLine(svg, scaleToPlot(heights, 0, 0.42), inkClass, delayClass);
      }
    },

    risk: function (svg) {
      drawAxes(svg, label("follow_up", "Follow-up time"));
      const grid = linearRange(0, 1, 80);
      addDrawnLine(svg, scaleToPlot(grid.map(function (time) { return Math.exp(-0.75 * time); }), 0.2, 1), "ink-slate");
      addDrawnLine(svg, scaleToPlot(grid.map(function (time) { return Math.exp(-1.6 * time); }), 0.2, 1), "ink-navy", "d2");
    },

    contours: function (svg) {
      drawAxes(svg, label("joint_space", "Joint feature space"));
      const group = addElement(svg, "g", { transform: "translate(160 82) rotate(-28)" });
      [62, 48, 35, 23, 12].forEach(function (radiusX, index) {
        addElement(group, "ellipse", {
          rx: radiusX, ry: radiusX * 0.42, class: "fig-line draw ink-navy" + (index ? " d" + Math.min(index + 1, 4) : ""),
          pathLength: "1", fill: "none"
        });
      });
    },

    ridges: function (svg) {
      drawAxes(svg, label("repeated_windows", "Repeated windows"));
      const grid = linearRange(0, 1, 120);
      const ridgeSpecs = [["ink-navy", 0.42, 0], ["ink-slate", 0.46, 1], ["ink-accent", 0.5, 2], ["ink-navy", 0.54, 3]];
      ridgeSpecs.forEach(function ([inkClass, mean, ridgeIndex]) {
        const baselineY = 132 - ridgeIndex * 16;
        const points = grid.map(function (point) {
          const x = plotLeft + 4 + (plotRight - plotLeft - 8) * point;
          return [x, baselineY - 44 * Math.exp(-0.5 * Math.pow((point - mean) / 0.1, 2))];
        });
        addDrawnLine(svg, points, inkClass, ridgeIndex ? "d" + (ridgeIndex + 1) : "", ridgeIndex === 3 ? { style: "opacity:.55" } : null);
      });
    },

    activity: function (svg) {
      drawAxes(svg, label("time_of_day", "Time of day"));
      const nextRandom = createSeededRandom(11);
      const grid = linearRange(0, 1, 160);
      const intensities = grid.map(function (time, index) {
        const envelope = Math.exp(-0.5 * Math.pow((time - 0.5) / 0.2, 2));
        return 0.08 + envelope * (0.55 + 0.35 * Math.sin(index * 1.3) + 0.15 * nextRandom());
      });
      addDrawnLine(svg, scaleToPlot(intensities, 0, 1.1), "ink-navy");
    },

    multitrace: function (svg) {
      drawAxes(svg, label("time", "Time"));
      const grid = linearRange(0, 1, 120);
      [["ink-accent", 0.78, 1.0, ""], ["ink-slate", 0.55, 2.1, "d2"], ["ink-navy", 0.32, 3.3, "d3"]].forEach(function ([inkClass, level, phase, delayClass]) {
        const values = grid.map(function (time) {
          return level + 0.07 * Math.sin(time * 22 + phase) + 0.04 * Math.sin(time * 9 + phase * 2);
        });
        addDrawnLine(svg, scaleToPlot(values, 0, 1), inkClass, delayClass);
      });
    },

    heatmap: function (svg) {
      addElement(svg, "text", { x: plotLeft, y: 170, class: "fig-label" }, label("spatial_features", "Spatial features"));
      const columnCount = 12;
      const rowCount = 6;
      const cellWidth = (plotRight - plotLeft) / columnCount;
      const cellHeight = (plotBottom - plotTop) / rowCount;
      const nextRandom = createSeededRandom(3);
      const navyShades = ["#154677", "#3d6690", "#8aa2bb", "#c5d1dd", "#f2e3c3"];
      for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
        for (let columnIndex = 0; columnIndex < columnCount; columnIndex++) {
          const smoothField = 0.5 + 0.35 * Math.sin(columnIndex / 2.2 + rowIndex / 1.7) + 0.15 * nextRandom();
          const shadeIndex = Math.max(0, Math.min(navyShades.length - 1, Math.floor((1 - smoothField) * navyShades.length)));
          addElement(svg, "rect", {
            x: plotLeft + columnIndex * cellWidth, y: plotTop + rowIndex * cellHeight,
            width: cellWidth - 1.5, height: cellHeight - 1.5, fill: navyShades[shadeIndex], class: "fade-cell",
            style: "transition-delay:" + ((columnIndex + rowIndex) * 0.04).toFixed(2) + "s"
          });
        }
      }
    }
  };

  document.querySelectorAll("svg[data-figure]").forEach(function (svg) {
    svg.setAttribute("viewBox", "0 0 " + figureWidth + " " + figureHeight);
    svg.setAttribute("aria-hidden", "true");
    const renderFigure = figureRenderers[svg.dataset.figure];
    if (renderFigure) renderFigure(svg);
  });

  /* ---------- Hero: a glucose trace collapses into its distribution ---------- */

  function renderHeroFigure(svg) {
    const viewWidth = 460;
    const viewHeight = 300;
    const traceLeft = 34;
    const traceRight = 318;
    const densityLeft = 336;
    const densityMaxWidth = 110;
    const valueTop = 18;
    const valueBottom = 262;
    const glucoseMinimum = 50;
    const glucoseMaximum = 260;
    svg.setAttribute("viewBox", "0 0 " + viewWidth + " " + viewHeight);

    const glucoseToY = function (glucose) {
      return valueBottom - (valueBottom - valueTop) * (glucose - glucoseMinimum) / (glucoseMaximum - glucoseMinimum);
    };

    const glucoseValues = simulateGlucoseTrace(21, 220, 112, 62, 7);

    addElement(svg, "rect", { x: traceLeft, y: glucoseToY(180), width: densityLeft + densityMaxWidth - traceLeft, height: glucoseToY(70) - glucoseToY(180), class: "range-band" });
    addElement(svg, "path", { d: "M" + traceLeft + " " + valueTop + "V" + valueBottom + "H" + traceRight, class: "axis" });
    addElement(svg, "path", { d: "M" + densityLeft + " " + valueTop + "V" + valueBottom + "H" + (densityLeft + densityMaxWidth), class: "axis" });
    [70, 180].forEach(function (threshold) {
      addElement(svg, "text", { x: traceLeft - 6, y: glucoseToY(threshold) + 3, "text-anchor": "end", class: "axis-label" }, String(threshold));
    });
    addElement(svg, "text", { x: traceLeft, y: valueBottom + 22, class: "axis-label" }, label("cgm_24h", "CGM · 24 h"));
    addElement(svg, "text", { x: densityLeft, y: valueBottom + 22, class: "axis-label" }, label("glucodensity", "Glucodensity"));

    const tracePoints = glucoseValues.map(function (glucose, index) {
      return [traceLeft + 4 + (traceRight - traceLeft - 8) * index / (glucoseValues.length - 1), glucoseToY(glucose)];
    });
    const tracePath = addElement(svg, "path", { d: pointsToPath(tracePoints), class: "trace", pathLength: "1" });

    const evaluationGlucose = linearRange(glucoseMinimum, glucoseMaximum, 90);
    const densityValues = kernelDensityEstimate(glucoseValues, evaluationGlucose, 9);
    const maximumDensity = Math.max.apply(null, densityValues);
    const densityPoints = evaluationGlucose.map(function (glucose, index) {
      return [densityLeft + densityMaxWidth * densityValues[index] / maximumDensity, glucoseToY(glucose)];
    });
    const densityGroup = addElement(svg, "g", { style: "transform-origin:" + densityLeft + "px 0; transform-box: view-box" });
    addElement(densityGroup, "path", {
      d: "M" + densityLeft + " " + glucoseToY(glucoseMinimum) + pointsToPath(densityPoints).replace("M", "L") + "L" + densityLeft + " " + glucoseToY(glucoseMaximum) + "Z",
      class: "density-fill", style: "opacity:.16"
    });
    addElement(densityGroup, "path", { d: pointsToPath(densityPoints), class: "density-line" });

    if (prefersReducedMotion) return;

    /* Act 1: the trace is recorded. Act 2: readings travel right and pile up into the distribution. */
    const traceDuration = 2200;
    tracePath.style.strokeDasharray = "1";
    tracePath.style.strokeDashoffset = "1";
    tracePath.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: traceDuration, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" });
    densityGroup.animate([{ transform: "scaleX(0)", opacity: 0 }, { transform: "scaleX(1)", opacity: 1 }], { duration: 1400, delay: traceDuration - 300, easing: "cubic-bezier(.22,.61,.36,1)", fill: "backwards" });

    const particleCount = 26;
    for (let particleIndex = 0; particleIndex < particleCount; particleIndex++) {
      const sourcePoint = tracePoints[Math.floor((particleIndex + 0.5) / particleCount * tracePoints.length)];
      const particle = addElement(svg, "circle", { cx: sourcePoint[0], cy: sourcePoint[1], r: 2.4, class: "particle", opacity: 0 });
      const travelDistance = densityLeft + 3 - sourcePoint[0];
      particle.animate([
        { opacity: 0, transform: "translateX(0)" },
        { opacity: 0.9, transform: "translateX(0)", offset: 0.15 },
        { opacity: 0, transform: "translateX(" + travelDistance + "px)" }
      ], { duration: 1100, delay: traceDuration * (particleIndex / particleCount) * 0.6 + 900, easing: "cubic-bezier(.55,0,.45,1)", fill: "both" });
    }
  }

  const heroSvg = document.getElementById("hero-figure");
  if (heroSvg) renderHeroFigure(heroSvg);

  /* ---------- Demonstration: same mean, different physiology ---------- */

  function renderSameMeanDemo(svg) {
    const viewWidth = 560;
    const viewHeight = 260;
    const traceLeft = 34;
    const traceRight = 400;
    const densityLeft = 420;
    const densityMaxWidth = 130;
    const valueTop = 10;
    const valueBottom = 230;
    const glucoseMinimum = 30;
    const glucoseMaximum = 300;
    const targetMean = 140;
    svg.setAttribute("viewBox", "0 0 " + viewWidth + " " + viewHeight);

    const glucoseToY = function (glucose) {
      return valueBottom - (valueBottom - valueTop) * (glucose - glucoseMinimum) / (glucoseMaximum - glucoseMinimum);
    };

    function centerOnMean(values) {
      const currentMean = values.reduce(function (sum, value) { return sum + value; }, 0) / values.length;
      return values.map(function (value) { return value - currentMean + targetMean; });
    }

    const stablePatient = centerOnMean(simulateGlucoseTrace(4, 200, 130, 14, 3));
    /* Person B: large post-meal spikes followed by dips, same overall mean. */
    const noiseRandom = createGaussianSampler(createSeededRandom(9));
    const variablePatient = centerOnMean(linearRange(0, 1, 200).map(function (timeFraction) {
      const oscillation = 55 * Math.sin(2 * Math.PI * 3.2 * timeFraction + 0.4) + 20 * Math.sin(2 * Math.PI * 7.5 * timeFraction + 1.3);
      const skewedOscillation = oscillation > 0 ? oscillation * 2 : oscillation;
      return skewedOscillation + 4 * noiseRandom();
    }));

    addElement(svg, "path", { d: "M" + traceLeft + " " + valueTop + "V" + valueBottom + "H" + traceRight, class: "fig-axis" });
    addElement(svg, "path", { d: "M" + densityLeft + " " + valueTop + "V" + valueBottom + "H" + (densityLeft + densityMaxWidth), class: "fig-axis" });
    [70, 140, 250].forEach(function (threshold) {
      addElement(svg, "text", { x: traceLeft - 6, y: glucoseToY(threshold) + 3, "text-anchor": "end", class: "fig-label" }, String(threshold));
    });
    addElement(svg, "line", { x1: traceLeft, x2: densityLeft + densityMaxWidth, y1: glucoseToY(targetMean), y2: glucoseToY(targetMean), stroke: "#154677", "stroke-dasharray": "4 4", opacity: ".45" });
    addElement(svg, "text", { x: traceLeft, y: valueBottom + 22, class: "fig-label" }, label("glucose_24h", "Glucose over 24 h (mg/dL)"));
    addElement(svg, "text", { x: densityLeft, y: valueBottom + 22, class: "fig-label" }, label("distribution", "Distribution"));

    const evaluationGlucose = linearRange(glucoseMinimum, glucoseMaximum, 110);
    const patientSpecs = [[stablePatient, "ink-slate", ""], [variablePatient, "ink-navy", "d2"]];
    const densityCurves = patientSpecs.map(function ([values]) { return kernelDensityEstimate(values, evaluationGlucose, 8); });
    const sharedMaximumDensity = Math.max.apply(null, densityCurves.map(function (curve) { return Math.max.apply(null, curve); }));

    patientSpecs.forEach(function ([values, inkClass, delayClass], patientIndex) {
      const tracePoints = values.map(function (glucose, index) {
        return [traceLeft + 4 + (traceRight - traceLeft - 8) * index / (values.length - 1), glucoseToY(glucose)];
      });
      addDrawnLine(svg, tracePoints, inkClass, delayClass);
      const densityPoints = evaluationGlucose.map(function (glucose, index) {
        return [densityLeft + densityMaxWidth * densityCurves[patientIndex][index] / sharedMaximumDensity, glucoseToY(glucose)];
      });
      addDrawnLine(svg, densityPoints, inkClass, patientIndex ? "d4" : "d3");
    });

    function percentOfTime(values, predicate) {
      return Math.round(100 * values.filter(predicate).length / values.length);
    }
    const statisticsByPatient = {
      stable: { below: percentOfTime(stablePatient, function (value) { return value < 70; }), above: percentOfTime(stablePatient, function (value) { return value > 250; }) },
      variable: { below: percentOfTime(variablePatient, function (value) { return value < 70; }), above: percentOfTime(variablePatient, function (value) { return value > 250; }) }
    };
    document.querySelectorAll("[data-stat]").forEach(function (element) {
      const [patientKey, statisticKey] = element.dataset.stat.split(".");
      element.textContent = statisticsByPatient[patientKey][statisticKey] + "%";
    });
  }

  const demoSvg = document.getElementById("same-mean-figure");
  if (demoSvg) renderSameMeanDemo(demoSvg);

  /* ---------- Scroll reveal ---------- */

  const revealTargets = document.querySelectorAll(".reveal, .reveal-stagger, .figure-host");
  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    const revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });
    revealTargets.forEach(function (target) { revealObserver.observe(target); });
  } else {
    revealTargets.forEach(function (target) { target.classList.add("is-visible"); });
  }


  /* ---------- Time-in-range explorer (mathematics page) ---------- */

  function renderTimeInRangeWidget(widget) {
    const svg = widget.querySelector("svg");
    const lowerInput = widget.querySelector("[data-tir-lower]");
    const upperInput = widget.querySelector("[data-tir-upper]");
    const viewWidth = 420;
    const viewHeight = 220;
    const plotLeftEdge = 30;
    const plotRightEdge = 410;
    const plotBaseline = 186;
    const plotTopEdge = 12;
    const glucoseMinimum = 40;
    const glucoseMaximum = 300;
    svg.setAttribute("viewBox", "0 0 " + viewWidth + " " + viewHeight);

    /* A synthetic glucodensity: a main mode near 110 mg/dL and a post-meal shoulder near 190 mg/dL. */
    const glucoseGrid = linearRange(glucoseMinimum, glucoseMaximum, 261);
    const densityValues = glucoseGrid.map(function (glucose) {
      return 0.72 * gaussianDensity(glucose, 112, 18) + 0.22 * gaussianDensity(glucose, 188, 28) + 0.06 * gaussianDensity(glucose, 62, 8);
    });
    const gridStep = glucoseGrid[1] - glucoseGrid[0];
    const totalMass = densityValues.reduce(function (sum, value) { return sum + value * gridStep; }, 0);
    const maximumDensity = Math.max.apply(null, densityValues);
    const glucoseToX = function (glucose) { return plotLeftEdge + (plotRightEdge - plotLeftEdge) * (glucose - glucoseMinimum) / (glucoseMaximum - glucoseMinimum); };
    const densityToY = function (density) { return plotBaseline - (plotBaseline - plotTopEdge) * density / maximumDensity; };
    const curvePoints = glucoseGrid.map(function (glucose, index) { return [glucoseToX(glucose), densityToY(densityValues[index])]; });

    const shadedArea = addElement(svg, "path", { class: "tir-area" });
    addElement(svg, "path", { d: "M" + plotLeftEdge + " " + plotTopEdge + "V" + plotBaseline + "H" + plotRightEdge, class: "fig-axis" });
    addElement(svg, "path", { d: pointsToPath(curvePoints), class: "tir-line" });
    const lowerLine = addElement(svg, "line", { class: "tir-threshold", y1: plotTopEdge, y2: plotBaseline });
    const upperLine = addElement(svg, "line", { class: "tir-threshold", y1: plotTopEdge, y2: plotBaseline });
    [50, 100, 150, 200, 250, 300].forEach(function (tick) {
      addElement(svg, "text", { x: glucoseToX(tick), y: plotBaseline + 16, "text-anchor": "middle", class: "fig-label" }, String(tick));
    });
    addElement(svg, "text", { x: plotRightEdge, y: plotBaseline + 32, "text-anchor": "end", class: "fig-label" }, label("glucose_axis", "Glucose (mg/dL)"));
    addElement(svg, "text", { x: plotLeftEdge + 6, y: plotTopEdge + 8, class: "fig-label" }, label("density_axis", "Density"));

    function update(changedInput) {
      let lowerThreshold = Number(lowerInput.value);
      let upperThreshold = Number(upperInput.value);
      if (lowerThreshold > upperThreshold) {
        if (changedInput === lowerInput) { upperThreshold = lowerThreshold; upperInput.value = upperThreshold; }
        else { lowerThreshold = upperThreshold; lowerInput.value = lowerThreshold; }
      }
      const pointsInRange = [];
      let massInRange = 0;
      glucoseGrid.forEach(function (glucose, index) {
        if (glucose >= lowerThreshold && glucose <= upperThreshold) {
          pointsInRange.push(curvePoints[index]);
          massInRange += densityValues[index] * gridStep;
        }
      });
      shadedArea.setAttribute("d", pointsInRange.length
        ? "M" + glucoseToX(lowerThreshold) + " " + plotBaseline + pointsToPath(pointsInRange).replace("M", "L") + "L" + glucoseToX(upperThreshold) + " " + plotBaseline + "Z"
        : "");
      lowerLine.setAttribute("x1", glucoseToX(lowerThreshold)); lowerLine.setAttribute("x2", glucoseToX(lowerThreshold));
      upperLine.setAttribute("x1", glucoseToX(upperThreshold)); upperLine.setAttribute("x2", glucoseToX(upperThreshold));
      widget.querySelector("[data-tir-lower-value]").textContent = lowerThreshold;
      widget.querySelector("[data-tir-upper-value]").textContent = upperThreshold;
      widget.querySelector("[data-tir-result]").textContent = Math.round(100 * massInRange / totalMass) + "%";
    }
    lowerInput.addEventListener("input", function () { update(lowerInput); });
    upperInput.addEventListener("input", function () { update(upperInput); });
    update(null);
  }

  document.querySelectorAll("[data-tir-widget]").forEach(renderTimeInRangeWidget);

  /* KaTeX is only loaded on the mathematics page. */
  if (window.renderMathInElement) {
    window.renderMathInElement(document.body, {
      delimiters: [{ left: "\\[", right: "\\]", display: true }, { left: "\\(", right: "\\)", display: false }],
      throwOnError: false
    });
  }

  /* ---------- Publications: topic filter and search ---------- */

  const publicationList = document.querySelector("[data-pub-list]");
  if (publicationList) {
    const publicationItems = Array.from(publicationList.querySelectorAll(".pub-item"));
    const topicButtons = Array.from(document.querySelectorAll("[data-pub-tools] [data-topic]"));
    const searchInput = document.querySelector("[data-pub-search]");
    const countOutput = document.querySelector("[data-pub-count]");
    const emptyMessage = document.querySelector("[data-pub-empty]");
    let selectedTopic = "all";

    function normalize(text) {
      return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    }
    const searchableTextByItem = new Map(publicationItems.map(function (item) { return [item, normalize(item.textContent)]; }));

    function applyFilters() {
      const query = normalize(searchInput.value.trim());
      let visibleCount = 0;
      publicationItems.forEach(function (item) {
        const matchesTopic = selectedTopic === "all" || item.dataset.topic === selectedTopic;
        const matchesQuery = !query || searchableTextByItem.get(item).includes(query);
        item.hidden = !(matchesTopic && matchesQuery);
        if (!item.hidden) visibleCount++;
      });
      countOutput.textContent = visibleCount;
      emptyMessage.hidden = visibleCount > 0;
    }
    topicButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        selectedTopic = button.dataset.topic;
        topicButtons.forEach(function (other) { other.setAttribute("aria-pressed", String(other === button)); });
        applyFilters();
      });
    });
    searchInput.addEventListener("input", applyFilters);
  }

  /* ---------- Password-protected content (code page) ---------- */
  /* Same parameters as scripts/protect.mjs: PBKDF2-SHA256 -> AES-256-GCM. */

  function base64ToBytes(text) {
    return Uint8Array.from(atob(text), function (character) { return character.charCodeAt(0); });
  }
  function bytesToBase64(bytes) {
    return btoa(String.fromCharCode.apply(null, new Uint8Array(bytes)));
  }

  const vault = document.querySelector("[data-vault]");
  if (vault && window.crypto && window.crypto.subtle) {
    const payload = JSON.parse(vault.querySelector("[data-vault-payload]").textContent || "{}");
    const encryptedContent = payload.content && (payload.content[vault.dataset.lang] || payload.content.en);
    const storageKey = "glucodensity:vault:" + payload.salt;
    const form = vault.querySelector("[data-vault-form]");
    const passwordInput = vault.querySelector("[data-vault-input]");
    const submitButton = form.querySelector("button");
    const errorMessage = vault.querySelector("[data-vault-error]");
    const contentHost = vault.querySelector("[data-vault-content]");

    async function deriveKey(password) {
      const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
      return crypto.subtle.deriveKey(
        { name: "PBKDF2", hash: "SHA-256", salt: base64ToBytes(payload.salt), iterations: payload.iterations },
        passwordKey, { name: "AES-GCM", length: 256 }, true, ["decrypt"]
      );
    }
    async function revealWith(key) {
      const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(encryptedContent.iv) }, key, base64ToBytes(encryptedContent.data));
      contentHost.innerHTML = new TextDecoder().decode(plaintext);
      contentHost.hidden = false;
      form.hidden = true;
    }

    if (!encryptedContent) {
      form.hidden = true;
    } else {
      /* Remember the derived key (not the password) so the section stays open across pages and languages. */
      const rememberedKey = localStorage.getItem(storageKey);
      if (rememberedKey) {
        crypto.subtle.importKey("raw", base64ToBytes(rememberedKey), "AES-GCM", false, ["decrypt"])
          .then(revealWith)
          .catch(function () { localStorage.removeItem(storageKey); });
      }
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        submitButton.disabled = true;
        errorMessage.hidden = true;
        try {
          const key = await deriveKey(passwordInput.value);
          await revealWith(key);
          try { localStorage.setItem(storageKey, bytesToBase64(await crypto.subtle.exportKey("raw", key))); } catch (storageError) { /* private mode */ }
        } catch (decryptError) {
          errorMessage.textContent = vault.dataset.error || label("vault_wrong", "Incorrect password.");
          errorMessage.hidden = false;
          vault.classList.remove("is-shaking");
          void vault.offsetWidth;
          vault.classList.add("is-shaking");
          passwordInput.select();
        } finally {
          submitButton.disabled = false;
        }
      });
    }
  }

  /* ---------- Navigation: mobile menu and language menu ---------- */

  const menuToggle = document.querySelector(".menu-toggle");
  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!isOpen));
      menuToggle.closest(".nav-bar").classList.toggle("is-open", !isOpen);
    });
  }

  const languageButton = document.querySelector(".language-menu-button");
  const languageList = document.getElementById("language-menu-list");
  if (languageButton && languageList) {
    function setLanguageMenu(open) {
      languageButton.setAttribute("aria-expanded", String(open));
      languageList.hidden = !open;
    }
    languageButton.addEventListener("click", function (event) {
      event.stopPropagation();
      setLanguageMenu(languageList.hidden);
    });
    document.addEventListener("click", function (event) {
      if (!languageList.hidden && !languageList.contains(event.target)) setLanguageMenu(false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !languageList.hidden) { setLanguageMenu(false); languageButton.focus(); }
    });
  }
})();
