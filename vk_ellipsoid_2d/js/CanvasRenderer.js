export class CanvasRenderer {
    constructor(canvas, maxRadius = 10) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.maxRadius = maxRadius;
        this.padding = 40;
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

    toMath(px, py) {
        const cx = this.canvas.width / 2;
        const cy = this.canvas.height / 2;
        return {
            x: (px - cx) / this.scale,
            y: (cy - py) / this.scale
        };
    }

render(points, currentEllipse, bestEllipse, selectedEllipse = null, idealResult = null) {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;
        const cx = w / 2;
        const cy = h / 2;

        ctx.clearRect(0, 0, w, h);

        // 1. Сетка с шагом 1
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1;
        for (let i = -this.maxRadius; i <= this.maxRadius; i++) {
            const pos = this.toScreen(i, i);
            ctx.beginPath();
            ctx.moveTo(pos.px, this.padding);
            ctx.lineTo(pos.px, h - this.padding);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(this.padding, pos.py);
            ctx.lineTo(w - this.padding, pos.py);
            ctx.stroke();
        }

        // 2. Ограничивающий круг R = 10
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, this.maxRadius * this.scale, 0, 2 * Math.PI);
        ctx.stroke();

        // 3. Оси координат X и Y
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(this.padding - 10, cy);
        ctx.lineTo(w - this.padding + 10, cy);
        ctx.moveTo(cx, this.padding - 10);
        ctx.lineTo(cx, h - this.padding + 10);
        ctx.stroke();

        ctx.fillStyle = '#6b7280';
        ctx.font = '11px sans-serif';
        for (let i = -this.maxRadius; i <= this.maxRadius; i += 2) {
            if (i === 0) continue;
            const p = this.toScreen(i, 0);
            ctx.fillText(i.toString(), p.px - 6, cy + 14);
            const py = this.toScreen(0, i);
            ctx.fillText(i.toString(), cx + 6, py.py + 4);
        }

        // 4. Текущий кандидат (оранжевый пунктир)
        if (currentEllipse) {
            this.drawEllipse(currentEllipse, '#f97316', 2, [6, 4], false);
        }

        // 5. Лучший допустимый эллипс (зелёная сплошная линия + центр и оси)
        if (bestEllipse) {
            this.drawEllipse(bestEllipse, '#059669', 3, [], true);
        }

        // 6. Выбранный пользователем в таблице эллипс (синий)
        if (selectedEllipse) {
            this.drawEllipse(selectedEllipse, '#2563eb', 3, [], true);
        }

if (idealResult && idealResult.ready && idealResult.ellipse) {
    this.drawEllipse(idealResult.ellipse, '#7c3aed', 2.0, [6, 3], true);
    for (const sp of idealResult.supportPoints) {
        const scr = this.toScreen(sp.x, sp.y);
        ctx.strokeStyle = '#7c3aed';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(scr.px, scr.py, 7.5, 0, 2 * Math.PI);
        ctx.stroke();
    }
}

        // 7. Точки
        for (const p of points) {
            const scr = this.toScreen(p.x, p.y);
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.arc(scr.px, scr.py, 5, 0, 2 * Math.PI);
            ctx.fill();

            ctx.fillStyle = '#111827';
            ctx.font = '11px monospace';
            ctx.fillText(`(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`, scr.px + 7, scr.py - 5);
        }
    }

    drawEllipse(ell, color, lineWidth, dash, showAxes) {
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

        if (showAxes) {
            ctx.setLineDash([3, 3]);
            ctx.lineWidth = 1;
            const cosA = Math.cos(ell.angleRad);
            const sinA = Math.sin(ell.angleRad);

            // Большая ось
            const pA1 = this.toScreen(ell.centerX - ell.semiAxisA * cosA, ell.centerY - ell.semiAxisA * sinA);
            const pA2 = this.toScreen(ell.centerX + ell.semiAxisA * cosA, ell.centerY + ell.semiAxisA * sinA);
            ctx.beginPath();
            ctx.moveTo(pA1.px, pA1.py);
            ctx.lineTo(pA2.px, pA2.py);
            ctx.stroke();

            // Центр эллипса
            ctx.setLineDash([]);
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(scrCenter.px, scrCenter.py, 4, 0, 2 * Math.PI);
            ctx.fill();
        }

        ctx.restore();
    }
}
