/* Glucodensity site: synthetic illustrative figures + scroll-reveal. No dependencies. */
(function () {
  "use strict";

  const svgNamespace = "http://www.w3.org/2000/svg";
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
      drawAxes(svg, "Time");
      const glucoseValues = simulateGlucoseTrace(7, 140, 115, 45, 6);
      addDrawnLine(svg, scaleToPlot(glucoseValues, 70, 230), "ink-navy");
    },

    densities: function (svg) {
      drawAxes(svg, "Measurement value");
      const grid = linearRange(0, 1, 120);
      const curveSpecs = [[0.32, 0.1, "ink-navy", ""], [0.5, 0.15, "ink-slate", "d2"], [0.66, 0.08, "ink-sand", "d3"]];
      for (const [mean, spread, inkClass, delayClass] of curveSpecs) {
        const heights = grid.map(function (point) { return gaussianDensity(point, mean, spread) * spread; });
        addDrawnLine(svg, scaleToPlot(heights, 0, 0.42), inkClass, delayClass);
      }
    },

    risk: function (svg) {
      drawAxes(svg, "Follow-up time");
      const grid = linearRange(0, 1, 80);
      addDrawnLine(svg, scaleToPlot(grid.map(function (time) { return Math.exp(-0.75 * time); }), 0.2, 1), "ink-slate");
      addDrawnLine(svg, scaleToPlot(grid.map(function (time) { return Math.exp(-1.6 * time); }), 0.2, 1), "ink-navy", "d2");
    },

    contours: function (svg) {
      drawAxes(svg, "Joint feature space");
      const group = addElement(svg, "g", { transform: "translate(160 82) rotate(-28)" });
      [62, 48, 35, 23, 12].forEach(function (radiusX, index) {
        addElement(group, "ellipse", {
          rx: radiusX, ry: radiusX * 0.42, class: "fig-line draw ink-navy" + (index ? " d" + Math.min(index + 1, 4) : ""),
          pathLength: "1", fill: "none"
        });
      });
    },

    ridges: function (svg) {
      drawAxes(svg, "Repeated windows");
      const grid = linearRange(0, 1, 120);
      const ridgeSpecs = [["ink-navy", 0.42, 0], ["ink-slate", 0.46, 1], ["ink-sand", 0.5, 2], ["ink-navy", 0.54, 3]];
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
      drawAxes(svg, "Time of day");
      const nextRandom = createSeededRandom(11);
      const grid = linearRange(0, 1, 160);
      const intensities = grid.map(function (time, index) {
        const envelope = Math.exp(-0.5 * Math.pow((time - 0.5) / 0.2, 2));
        return 0.08 + envelope * (0.55 + 0.35 * Math.sin(index * 1.3) + 0.15 * nextRandom());
      });
      addDrawnLine(svg, scaleToPlot(intensities, 0, 1.1), "ink-navy");
    },

    multitrace: function (svg) {
      drawAxes(svg, "Time");
      const grid = linearRange(0, 1, 120);
      [["ink-sand", 0.78, 1.0, ""], ["ink-slate", 0.55, 2.1, "d2"], ["ink-navy", 0.32, 3.3, "d3"]].forEach(function ([inkClass, level, phase, delayClass]) {
        const values = grid.map(function (time) {
          return level + 0.07 * Math.sin(time * 22 + phase) + 0.04 * Math.sin(time * 9 + phase * 2);
        });
        addDrawnLine(svg, scaleToPlot(values, 0, 1), inkClass, delayClass);
      });
    },

    heatmap: function (svg) {
      addElement(svg, "text", { x: plotLeft, y: 170, class: "fig-label" }, "Spatial features");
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
    addElement(svg, "text", { x: traceLeft, y: valueBottom + 22, class: "axis-label" }, "CGM · 24 h");
    addElement(svg, "text", { x: densityLeft, y: valueBottom + 22, class: "axis-label" }, "Glucodensity");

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
    addElement(svg, "text", { x: traceLeft, y: valueBottom + 22, class: "fig-label" }, "Glucose over 24 h (mg/dL)");
    addElement(svg, "text", { x: densityLeft, y: valueBottom + 22, class: "fig-label" }, "Distribution");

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

  /* ---------- Navigation: mobile toggle + active section ---------- */

  const menuToggle = document.querySelector(".menu-toggle");
  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      menuToggle.setAttribute("aria-expanded", String(menuToggle.getAttribute("aria-expanded") !== "true"));
    });
  }

  const navigationLinks = Array.from(document.querySelectorAll(".nav-links a"));
  const sectionsInNavigation = navigationLinks.map(function (link) { return document.querySelector(link.getAttribute("href")); }).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const activeSectionObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navigationLinks.forEach(function (link) {
          link.classList.toggle("is-active", link.getAttribute("href") === "#" + entry.target.id);
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    sectionsInNavigation.forEach(function (section) { activeSectionObserver.observe(section); });
  }
})();
