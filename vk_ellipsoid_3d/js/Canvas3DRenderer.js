export class Canvas3DRenderer {
    constructor(canvas, maxBound = 10) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.maxBound = maxBound;

        // Углы обзора камеры (азимут и наклон) и масштаб
        this.yaw = -0.65;
        this.pitch = 0.42;
        this.zoom = 1.0;

        this.isDragging = false;
        this.lastMouse = { x: 0, y: 0 };
        this.lastScene = { points: [], current: null, best: null, selected: null, ideal: null };

        this.bindCameraControls();
    }

    bindCameraControls() {
        this.canvas.addEventListener('mousedown', (e) => {
            if (e.button === 0) {
                this.isDragging = true;
                this.lastMouse = { x: e.clientX, y: e.clientY };
            }
        });

        window.addEventListener('mouseup', () => {
            this.isDragging = false;
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            const dx = e.clientX - this.lastMouse.x;
            const dy = e.clientY - this.lastMouse.y;
            this.lastMouse = { x: e.clientX, y: e.clientY };

            this.yaw -= dx * 0.008;
            this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * 0.008));
            this.render(
                this.lastScene.points,
                this.lastScene.current,
                this.lastScene.best,
                this.lastScene.selected,
                this.lastScene.ideal
            );
        });

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const factor = e.deltaY > 0 ? 0.92 : 1.08;
            this.zoom = Math.max(0.4, Math.min(2.5, this.zoom * factor));
            this.render(
                this.lastScene.points,
                this.lastScene.current,
                this.lastScene.best,
                this.lastScene.selected,
                this.lastScene.ideal
            );
        }, { passive: false });
    }

    // Перевод 3D-точки (математическая система: Z вверх) в координаты камеры и экрана
    project(x, y, z) {
        const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
        const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);

        // Поворот вокруг вертикальной оси Z
        const x1 = x * cy - y * sy;
        const y1 = x * sy + y * cy;

        // Наклон камеры (pitch)
        const camX = x1;
        const camY = z * cp - y1 * sp;
        const camZ = y1 * cp + z * sp; // глубина (больше = ближе к зрителю)

        const baseScale = (Math.min(this.canvas.width, this.canvas.height) * 0.36 / this.maxBound) * this.zoom;
        const fov = 45.0;
        const persp = fov / (fov - camZ);

        return {
            px: this.canvas.width / 2 + camX * baseScale * persp,
            py: this.canvas.height / 2 - camY * baseScale * persp,
            depth: camZ
        };
    }

    render(points, currentEllipsoid, bestEllipsoid, selectedEllipsoid = null, idealResult = null) {
        this.lastScene = {
            points: points || [],
            current: currentEllipsoid,
            best: bestEllipsoid,
            selected: selectedEllipsoid,
            ideal: idealResult
        };

        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // 1. Рисуем координатную сетку на плоскости Z = 0 и оси X, Y, Z
        this.drawAxesAndGrid();

        // 2. Собираем все 3D-объекты (грани эллипсоидов и точки) для сортировки по глубине
        const drawList = [];

        if (currentEllipsoid) {
            this.collectEllipsoidWireframe(drawList, currentEllipsoid, 'rgba(249, 115, 22, 0.35)');
        }
        if (bestEllipsoid) {
            this.collectEllipsoidSurface(drawList, bestEllipsoid, [5, 150, 105], 0.16, 'rgba(5, 150, 105, 0.35)');
        }
        if (selectedEllipsoid) {
            this.collectEllipsoidSurface(drawList, selectedEllipsoid, [37, 99, 235], 0.18, 'rgba(37, 99, 235, 0.45)');
        }

        // Добавляем точки и их проекции на плоскость Z = 0
        for (let i = 0; i < this.lastScene.points.length; i++) {
            const p = this.lastScene.points[i];
            const projPt = this.project(p.x, p.y, p.z);
            const projBase = this.project(p.x, p.y, 0.0);

            drawList.push({
                type: 'point',
                depth: projPt.depth,
                pt: projPt,
                base: projBase,
                raw: p
            });
        }

        // Сортируем от дальних объектов к ближним
        drawList.sort((a, b) => a.depth - b.depth);

        // 3. Отрисовываем отсортированные элементы
        for (const item of drawList) {
            if (item.type === 'quad') {
                this.drawQuad(item);
            } else if (item.type === 'line') {
                this.drawLine(item);
            } else if (item.type === 'point') {
                this.drawPoint(item);
            }
        }

        // 4. Подсвечиваем опорные точки идеального эллипсоида фиолетовыми кольцами
        if (idealResult && idealResult.ready && idealResult.supportPoints) {
            for (const sp of idealResult.supportPoints) {
                const projPt = this.project(sp.x, sp.y, sp.z);
                ctx.strokeStyle = '#7c3aed';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(projPt.px, projPt.py, 8, 0, 2 * Math.PI);
                ctx.stroke();
            }
        }
    }

    drawAxesAndGrid() {
        const ctx = this.ctx;
        const R = this.maxBound;

        // Тонкая сетка на базовой плоскости Z = 0
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1;
        for (let i = -R; i <= R; i += 2) {
            const p1 = this.project(i, -R, 0);
            const p2 = this.project(i, R, 0);
            ctx.beginPath();
            ctx.moveTo(p1.px, p1.py);
            ctx.lineTo(p2.px, p2.py);
            ctx.stroke();

            const p3 = this.project(-R, i, 0);
            const p4 = this.project(R, i, 0);
            ctx.beginPath();
            ctx.moveTo(p3.px, p3.py);
            ctx.lineTo(p4.px, p4.py);
            ctx.stroke();
        }

        // Главные оси X, Y, Z
        const axes = [
            { from: [-R, 0, 0], to: [R, 0, 0], label: 'X', color: '#dc2626' },
            { from: [0, -R, 0], to: [0, R, 0], label: 'Y', color: '#16a34a' },
            { from: [0, 0, -R], to: [0, 0, R], label: 'Z', color: '#2563eb' }
        ];

        ctx.font = 'bold 13px sans-serif';
        for (const ax of axes) {
            const pStart = this.project(...ax.from);
            const pEnd = this.project(...ax.to);

            ctx.strokeStyle = ax.color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(pStart.px, pStart.py);
            ctx.lineTo(pEnd.px, pEnd.py);
            ctx.stroke();

            ctx.fillStyle = ax.color;
            ctx.fillText(ax.label, pEnd.px + 6, pEnd.py + 4);
        }
    }

    // Перевод локальной точки эллипсоида (u, v, w) в мировые координаты (x, y, z)
    evalEllipsoidPoint(ell, u, v, w) {
        const axes = ell.axes || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
        const e0 = axes[0], e1 = axes[1], e2 = axes[2];
        return {
            x: ell.center.x + u * e0[0] + v * e1[0] + w * e2[0],
            y: ell.center.y + u * e0[1] + v * e1[1] + w * e2[1],
            z: ell.center.z + u * e0[2] + v * e1[2] + w * e2[2]
        };
    }

    // Полупрозрачная поверхность эллипсоида из четырёхугольников со светотенью
    collectEllipsoidSurface(drawList, ell, rgb, baseAlpha, strokeStyle) {
        const stacks = 14; // параллели
        const slices = 24; // меридианы
        const grid = [];

        for (let i = 0; i <= stacks; i++) {
            const phi = -Math.PI / 2 + (Math.PI * i) / stacks;
            const cosPhi = Math.cos(phi);
            const sinPhi = Math.sin(phi);
            const row = [];

            for (let j = 0; j <= slices; j++) {
                const theta = (2 * Math.PI * j) / slices;
                const u = ell.semiAxisA * cosPhi * Math.cos(theta);
                const v = ell.semiAxisB * cosPhi * Math.sin(theta);
                const w = ell.semiAxisC * sinPhi;

                const world = this.evalEllipsoidPoint(ell, u, v, w);
                const proj = this.project(world.x, world.y, world.z);
                row.push({ world, proj, nx: cosPhi * Math.cos(theta), ny: cosPhi * Math.sin(theta), nz: sinPhi });
            }
            grid.push(row);
        }

        // Источник света сверху-спереди
        const lx = 0.5, ly = -0.5, lz = 0.707;

        for (let i = 0; i < stacks; i++) {
            for (let j = 0; j < slices; j++) {
                const p00 = grid[i][j];
                const p10 = grid[i + 1][j];
                const p11 = grid[i + 1][j + 1];
                const p01 = grid[i][j + 1];

                const avgDepth = (p00.proj.depth + p10.proj.depth + p11.proj.depth + p01.proj.depth) * 0.25;

                // Вычисляем освещённость грани для объёмного эффекта
                const nDotL = Math.max(0.0, p00.nx * lx + p00.ny * ly + p00.nz * lz);
                const alpha = baseAlpha * (0.55 + 0.85 * nDotL);

                drawList.push({
                    type: 'quad',
                    depth: avgDepth,
                    pts: [p00.proj, p10.proj, p11.proj, p01.proj],
                    fillStyle: `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`,
                    strokeStyle: (i % 2 === 0 && j % 2 === 0) ? strokeStyle : null
                });
            }
        }
    }

    // Лёгкий каркас из трёх главных сечений для текущего кандидата (оранжевый)
    collectEllipsoidWireframe(drawList, ell, strokeStyle) {
        const segs = 36;
        const planes = [
            (t) => [ell.semiAxisA * Math.cos(t), ell.semiAxisB * Math.sin(t), 0],
            (t) => [ell.semiAxisA * Math.cos(t), 0, ell.semiAxisC * Math.sin(t)],
            (t) => [0, ell.semiAxisB * Math.cos(t), ell.semiAxisC * Math.sin(t)]
        ];

        for (const fn of planes) {
            for (let k = 0; k < segs; k++) {
                const t1 = (2 * Math.PI * k) / segs;
                const t2 = (2 * Math.PI * (k + 1)) / segs;
                const w1 = this.evalEllipsoidPoint(ell, ...fn(t1));
                const w2 = this.evalEllipsoidPoint(ell, ...fn(t2));
                const p1 = this.project(w1.x, w1.y, w1.z);
                const p2 = this.project(w2.x, w2.y, w2.z);

                drawList.push({
                    type: 'line',
                    depth: (p1.depth + p2.depth) * 0.5,
                    p1,
                    p2,
                    strokeStyle
                });
            }
        }
    }

    drawQuad(item) {
        const ctx = this.ctx;
        ctx.beginPath();
        ctx.moveTo(item.pts[0].px, item.pts[0].py);
        ctx.lineTo(item.pts[1].px, item.pts[1].py);
        ctx.lineTo(item.pts[2].px, item.pts[2].py);
        ctx.lineTo(item.pts[3].px, item.pts[3].py);
        ctx.closePath();

        ctx.fillStyle = item.fillStyle;
        ctx.fill();

        if (item.strokeStyle) {
            ctx.strokeStyle = item.strokeStyle;
            ctx.lineWidth = 0.7;
            ctx.stroke();
        }
    }

    drawLine(item) {
        const ctx = this.ctx;
        ctx.strokeStyle = item.strokeStyle;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(item.p1.px, item.p1.py);
        ctx.lineTo(item.p2.px, item.p2.py);
        ctx.stroke();
    }

    drawPoint(item) {
        const ctx = this.ctx;

        // Тонкая пунктирная «ножка» от точки до плоскости Z = 0 для ощущения высоты в 3D
        ctx.save();
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.35)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(item.base.px, item.base.py);
        ctx.lineTo(item.pt.px, item.pt.py);
        ctx.stroke();
        ctx.restore();

        // Тень на плоскости Z = 0
        ctx.fillStyle = 'rgba(107, 114, 128, 0.45)';
        ctx.beginPath();
        ctx.arc(item.base.px, item.base.py, 2.5, 0, 2 * Math.PI);
        ctx.fill();

        // Сама 3D-точка
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(item.pt.px, item.pt.py, 4.5, 0, 2 * Math.PI);
        ctx.fill();

        ctx.fillStyle = '#111827';
        ctx.font = '10px monospace';
        ctx.fillText(
            `(${item.raw.x.toFixed(1)},${item.raw.y.toFixed(1)},${item.raw.z.toFixed(1)})`,
            item.pt.px + 6,
            item.pt.py - 4
        );
    }
}
