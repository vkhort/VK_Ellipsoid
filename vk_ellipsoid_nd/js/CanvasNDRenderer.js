export class CanvasNDRenderer {
    constructor(canvas, maxRadius = 10) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.maxRadius = maxRadius;
        this.padding = 28;
        this.axisI = 0; // Индекс горизонтальной оси (0 .. n-1)
        this.axisJ = 1; // Индекс вертикальной оси (0 .. n-1)
    }

    setAxes(i, j) {
        this.axisI = i;
        this.axisJ = j;
    }

    get scale() {
        const minSide = Math.min(this.canvas.width, this.canvas.height);
        return (minSide / 2 - this.padding) / this.maxRadius;
    }

    toScreen(x, y) {
        const cx = this.canvas.width / 2;
        const cy = this.canvas.height / 2;
        return {
            px: cx + x * this.scale,
            py: cy - y * this.scale
        };
    }

    // Вычисляет 2D-проекцию n-мерного эллипсоида на пару осей (axisI, axisJ)
    projectEllipsoidTo2D(ell) {
        if (!ell || !ell.covMatrix) return null;
        const i = this.axisI;
        const j = this.axisJ;
        if (i >= ell.n || j >= ell.n) return null;

        const cx = ell.center[i];
        const cy = ell.center[j];

        // Подматрица 2x2 ковариационной матрицы Sigma = A^(-1)
        const s11 = ell.covMatrix.at(i, i);
        const s12 = ell.covMatrix.at(i, j);
        const s22 = ell.covMatrix.at(j, j);

        if (s11 <= 1e-13 || s22 <= 1e-13) return null;

        const trace = s11 + s22;
        const disc = Math.sqrt(Math.max(0.0, (s11 - s22) * (s11 - s22) + 4.0 * s12 * s12));
        const lambdaMax = 0.5 * (trace + disc);
        const lambdaMin = 0.5 * (trace - disc);

        if (lambdaMax <= 1e-13 || lambdaMin <= 1e-13) return null;

        const a = Math.sqrt(lambdaMax);
        const b = Math.sqrt(lambdaMin);
        const angleRad = 0.5 * Math.atan2(2.0 * s12, s11 - s22);

        return { centerX: cx, centerY: cy, semiAxisA: a, semiAxisB: b, angleRad };
    }

    render(points, currentEllipsoid, bestEllipsoid, selectedEllipsoid = null, steinerResult = null) {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;
        const cx = w / 2;
        const cy = h / 2;

        ctx.clearRect(0, 0, w, h);

        // 1. Координатная сетка (шаг 2)
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1;
        for (let k = -this.maxRadius; k <= this.maxRadius; k += 2) {
            const pos = this.toScreen(k, k);
            ctx.beginPath();
            ctx.moveTo(pos.px, this.padding);
            ctx.lineTo(pos.px, h - this.padding);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(this.padding, pos.py);
            ctx.lineTo(w - this.padding, pos.py);
            ctx.stroke();
        }

        // 2. Ограничивающий квадрат [-10, 10]
        const topLeft = this.toScreen(-this.maxRadius, this.maxRadius);
        const botRight = this.toScreen(this.maxRadius, -this.maxRadius);
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(topLeft.px, topLeft.py, botRight.px - topLeft.px, botRight.py - topLeft.py);

        // 3. Оси координат X_i и X_j
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(this.padding - 8, cy);
        ctx.lineTo(w - this.padding + 8, cy);
        ctx.moveTo(cx, this.padding - 8);
        ctx.lineTo(cx, h - this.padding + 8);
        ctx.stroke();

        // Подписи выбранных осей
        ctx.fillStyle = '#1d4ed8';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`X${this.axisI + 1}`, w - this.padding + 10, cy + 4);
        ctx.fillText(`X${this.axisJ + 1}`, cx + 6, this.padding - 10);

        // 4. Проекции эллипсоидов
        const projCurr = this.projectEllipsoidTo2D(currentEllipsoid);
        if (projCurr) {
            this.drawEllipse2D(projCurr, '#f97316', 1.8, [5, 4], false);
        }

        const projBest = this.projectEllipsoidTo2D(bestEllipsoid);
        if (projBest) {
            this.drawEllipse2D(projBest, '#059669', 2.5, [], true);
        }

        const projSel = this.projectEllipsoidTo2D(selectedEllipsoid);
        if (projSel) {
            this.drawEllipse2D(projSel, '#2563eb', 2.5, [], true);
        }

        const steinerEll = (steinerResult && steinerResult.ready) ? steinerResult.ellipsoid : null;
        const projSteiner = this.projectEllipsoidTo2D(steinerEll);
        if (projSteiner) {
            this.drawEllipse2D(projSteiner, '#7c3aed', 2.0, [5, 3], true);
        }

        // 5. Проекции точек (p[axisI], p[axisJ])
        for (const p of points) {
            if (this.axisI >= p.length || this.axisJ >= p.length) continue;
            const scr = this.toScreen(p[this.axisI], p[this.axisJ]);
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(scr.px, scr.py, 4, 0, 2 * Math.PI);
            ctx.fill();
        }

        if (steinerResult && steinerResult.ready && steinerResult.supportItems) {
            for (const item of steinerResult.supportItems) {
                const p = item.p;
                if (this.axisI >= p.length || this.axisJ >= p.length) continue;
                const scr = this.toScreen(p[this.axisI], p[this.axisJ]);
                ctx.strokeStyle = '#7c3aed';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(scr.px, scr.py, 7.5, 0, 2 * Math.PI);
                ctx.stroke();
            }
        }
    }

    drawEllipse2D(ell, color, lineWidth, dash, showCenter) {
        const ctx = this.ctx;
        const scrCenter = this.toScreen(ell.centerX, ell.centerY);

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.setLineDash(dash);

        ctx.beginPath();
        ctx.ellipse(
            scrCenter.px,
            scrCenter.py,
            ell.semiAxisA * this.scale,
            ell.semiAxisB * this.scale,
            -ell.angleRad,
            0,
            2 * Math.PI
        );
        ctx.stroke();

        if (showCenter) {
            ctx.setLineDash([]);
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(scrCenter.px, scrCenter.py, 3.5, 0, 2 * Math.PI);
            ctx.fill();
        }

        ctx.restore();
    }
}
