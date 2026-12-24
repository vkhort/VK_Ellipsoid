import { AxisAlignedEllipseProblem } from './AxisAlignedEllipseProblem.js';
import { CenteredRotatedEllipseProblem } from './CenteredRotatedEllipseProblem.js';
import { ShiftedAxisEllipseProblem } from './ShiftedAxisEllipseProblem.js';
import { GeneralEllipse2DProblem } from './GeneralEllipse2DProblem.js';
import { EllipsoidSolver } from './EllipsoidSolver.js';
import { CanvasRenderer } from './CanvasRenderer.js';
import { IdealEllipseCalculator } from './IdealEllipseCalculator.js';

class App {
    constructor() {
        this.canvas = document.getElementById('planeCanvas');
        this.renderer = new CanvasRenderer(this.canvas, 10);
        this.solver = new EllipsoidSolver(1e-8, 5000);
        this.problem = null;

        this.points = [];
        this.isRunning = false;
        this.timerId = null;
        this.lastSnapshot = null;

        this.bestVisualEllipsoid = null;
        this.lastAreaDrop = null;

        this.records = [];
        this.allSteps = [];
        this.selectedRecordIndex = -1;

        this.bindUI();
        this.bindCanvasEvents();
        this.loadPreset();
    }

    bindUI() {
        this.problemSelect = document.getElementById('problemSelect');
        this.btnPlayPause = document.getElementById('btnPlayPause');
        this.btnStep = document.getElementById('btnStep');
        this.btnReset = document.getElementById('btnReset');
        this.btnPreset = document.getElementById('btnPreset');
        this.btnClear = document.getElementById('btnClear');
        this.btnAddPoint = document.getElementById('btnAddPoint');
        this.btnExportCsv = document.getElementById('btnExportCsv');

        this.speedSlider = document.getElementById('speedSlider');
        this.speedValue = document.getElementById('speedValue');

        this.tabPoints = document.getElementById('tabPoints');
        this.tabHistory = document.getElementById('tabHistory');
        this.panePoints = document.getElementById('panePoints');
        this.paneHistory = document.getElementById('paneHistory');

        this.pointsBody = document.getElementById('pointsBody');
        this.historyBody = document.getElementById('historyBody');

        this.tabPoints.addEventListener('click', () => this.switchTab('points'));
        this.tabHistory.addEventListener('click', () => this.switchTab('history'));

        this.problemSelect.addEventListener('change', () => this.resetSearch());
        this.btnPlayPause.addEventListener('click', () => this.togglePlay());
        this.btnStep.addEventListener('click', () => {
            this.pause();
            this.doStep();
        });
        this.btnReset.addEventListener('click', () => this.resetSearch());
        this.btnPreset.addEventListener('click', () => this.loadPreset());
        this.btnClear.addEventListener('click', () => this.clearAll());
        this.btnAddPoint.addEventListener('click', () => this.addPointFromInputs());
        this.btnExportCsv.addEventListener('click', () => this.exportToCsv());

        this.speedSlider.addEventListener('input', () => {
            this.speedValue.textContent = this.speedSlider.value;
            if (this.isRunning) {
                this.pause();
                this.play();
            }
        });
    }

    switchTab(tab) {
        if (tab === 'points') {
            this.tabPoints.classList.add('active');
            this.tabHistory.classList.remove('active');
            this.panePoints.classList.add('active');
            this.paneHistory.classList.remove('active');
        } else {
            this.tabHistory.classList.add('active');
            this.tabPoints.classList.remove('active');
            this.paneHistory.classList.add('active');
            this.panePoints.classList.remove('active');
        }
    }

    addPointFromInputs() {
        const x = parseFloat(document.getElementById('inX').value);
        const y = parseFloat(document.getElementById('inY').value);

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            this.setStatus('Введите корректные числа X и Y.');
            return;
        }
        if (Math.hypot(x, y) > 10.0 + 1e-9) {
            this.setStatus('Точка должна лежать внутри круга радиуса R = 10.');
            return;
        }

        this.points.push({ x, y });
        document.getElementById('inX').value = '';
        document.getElementById('inY').value = '';
        this.renderPointsTable();
        this.resetSearch();
    }

    renderPointsTable() {
        this.pointsBody.innerHTML = '';
        this.points.forEach((p, idx) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${idx + 1}</td>
                <td>${p.x.toFixed(2)}</td>
                <td>${p.y.toFixed(2)}</td>
                <td><button class="del-btn" title="Удалить">✕</button></td>
            `;
            tr.querySelector('.del-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                this.points.splice(idx, 1);
                this.renderPointsTable();
                this.resetSearch();
            });
            this.pointsBody.appendChild(tr);
        });
    }

    bindCanvasEvents() {
        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const pt = this.renderer.toMath(e.clientX - rect.left, e.clientY - rect.top);
            if (Math.hypot(pt.x, pt.y) <= 10.0) {
                this.points.push({
                    x: Math.round(pt.x * 100) / 100,
                    y: Math.round(pt.y * 100) / 100
                });
                this.renderPointsTable();
                this.resetSearch();
            } else {
                this.setStatus('Точка должна находиться внутри серого круга R = 10.');
            }
        });

        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();
            const pt = this.renderer.toMath(e.clientX - rect.left, e.clientY - rect.top);
            let bestIdx = -1, bestDist = 0.7;
            for (let i = 0; i < this.points.length; i++) {
                const d = Math.hypot(this.points[i].x - pt.x, this.points[i].y - pt.y);
                if (d < bestDist) {
                    bestDist = d;
                    bestIdx = i;
                }
            }
            if (bestIdx !== -1) {
                this.points.splice(bestIdx, 1);
                this.renderPointsTable();
                this.resetSearch();
            }
        });
    }
    createProblemInstance() {
        const mode = this.problemSelect.value;
        switch (mode) {
            case 'axis_centered': return new AxisAlignedEllipseProblem(this.points);
            case 'rot_centered':  return new CenteredRotatedEllipseProblem(this.points);
            case 'axis_shifted':  return new ShiftedAxisEllipseProblem(this.points);
            case 'general':
            default:              return new GeneralEllipse2DProblem(this.points);
        }
    }

    loadPreset() {
        this.points = [
            { x: -1.5, y: -1.0 },
            { x:  5.5, y:  4.0 },
            { x:  0.8, y:  3.2 },
            { x:  3.2, y: -0.2 },
            { x:  2.0, y:  2.5 },
            { x:  4.0, y:  2.0 },
            { x:  0.2, y:  0.5 }
        ];
        this.renderPointsTable();
        this.resetSearch();
    }

    clearAll() {
        this.points = [];
        this.renderPointsTable();
        this.resetSearch();
    }

    resetSearch() {
        this.pause();
        this.bestVisualEllipsoid = null;
        this.lastAreaDrop = null;
        this.records = [];
        this.allSteps = [];
        this.selectedRecordIndex = -1;
        this.historyBody.innerHTML = '';
        document.getElementById('recordCount').textContent = '0';

        this.problem = this.createProblemInstance();

        if (!this.problem.isValid()) {
            this.lastSnapshot = null;
            this.setStatus('Недостаточно точек для выбранной постановки задачи.');
            this.updateMetrics(null);
            this.renderer.render(this.points, null, null, null);
            return;
        }

        this.solver.init(this.problem);
        this.lastSnapshot = this.solver.getSnapshot();
        this.setStatus(`Готов к запуску (размерность поиска q = ${this.problem.getDimension()}).`);
        this.processAndRender();
    }

    togglePlay() {
        if (this.isRunning) this.pause();
        else this.play();
    }

    play() {
        if (!this.problem || !this.problem.isValid()) return;
        if (this.lastSnapshot && this.lastSnapshot.isConverged) {
            this.resetSearch();
        }
        this.isRunning = true;
        this.btnPlayPause.textContent = '⏸ Пауза';
        const intervalMs = 1000 / Number(this.speedSlider.value);
        this.timerId = setInterval(() => this.doStep(), intervalMs);
    }

    pause() {
        this.isRunning = false;
        this.btnPlayPause.textContent = '▶ Пуск';
        if (this.timerId !== null) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
    }

    doStep() {
        if (!this.problem || !this.problem.isValid()) return;

        this.lastSnapshot = this.solver.step();
        this.processAndRender();

        if (this.lastSnapshot.isConverged) {
            this.pause();
            this.setStatus(`Поиск завершён за ${this.lastSnapshot.iteration} итераций!`);
        } else {
            this.setStatus(`Поиск в пространстве R^${this.problem.getDimension()}...`);
        }
    }

    isValidVisualEllipsoid(ell) {
        if (!ell || !Number.isFinite(ell.area)) return false;
        if (ell.semiAxisA > 40.0 || ell.semiAxisB > 40.0) return false;

        const cosA = Math.cos(ell.angleRad);
        const sinA = Math.sin(ell.angleRad);
        const a2 = ell.semiAxisA * ell.semiAxisA;
        const b2 = ell.semiAxisB * ell.semiAxisB;

        for (const p of this.points) {
            const dx = p.x - ell.centerX;
            const dy = p.y - ell.centerY;
            const u = dx * cosA + dy * sinA;
            const v = -dx * sinA + dy * cosA;
            if ((u * u) / a2 + (v * v) / b2 > 1.0001) {
                return false;
            }
        }
        return true;
    }
    processAndRender() {
        if (!this.lastSnapshot) {
            this.updateMetrics(null);
            this.renderer.render(this.points, null, null, null);
            return;
        }

        let boundaryCandidate = null;
        if (typeof this.problem.projectToBoundary === 'function') {
            boundaryCandidate = this.problem.projectToBoundary(this.lastSnapshot.currentPoint);
        } else {
            boundaryCandidate = this.problem.decodeSolution(this.lastSnapshot.currentPoint);
        }

        let recordUpdated = false;

        if (this.isValidVisualEllipsoid(boundaryCandidate)) {
            if (!this.bestVisualEllipsoid || boundaryCandidate.area < this.bestVisualEllipsoid.area - 1e-6) {
                if (this.bestVisualEllipsoid) {
                    this.lastAreaDrop = this.bestVisualEllipsoid.area - boundaryCandidate.area;
                }
                this.bestVisualEllipsoid = boundaryCandidate;
                recordUpdated = true;
            }
        }

        const solverBest = this.problem.decodeSolution(this.lastSnapshot.bestPoint);
        if (this.isValidVisualEllipsoid(solverBest)) {
            if (!this.bestVisualEllipsoid || solverBest.area < this.bestVisualEllipsoid.area - 1e-6) {
                if (this.bestVisualEllipsoid) {
                    this.lastAreaDrop = this.bestVisualEllipsoid.area - solverBest.area;
                }
                this.bestVisualEllipsoid = solverBest;
                recordUpdated = true;
            }
        }

        if (boundaryCandidate) {
            this.allSteps.push({
                iter: this.lastSnapshot.iteration,
                type: recordUpdated ? 'Рекорд (Зелёный)' : 'Кандидат (Оранжевый)',
                ellipsoid: { ...boundaryCandidate }
            });
        }

        if (recordUpdated && this.bestVisualEllipsoid) {
            this.addRecordRow(this.lastSnapshot.iteration, this.bestVisualEllipsoid);
        }

        this.updateMetrics(this.lastSnapshot);
        this.redrawCanvas(boundaryCandidate);
    }

    addRecordRow(iter, ell) {
        const idx = this.records.length;
        this.records.push({ iter: iter, ellipsoid: { ...ell } });
        document.getElementById('recordCount').textContent = this.records.length.toString();

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${iter}</td>
            <td>(${ell.centerX.toFixed(2)}, ${ell.centerY.toFixed(2)})</td>
            <td>${ell.semiAxisA.toFixed(3)}</td>
            <td>${ell.semiAxisB.toFixed(3)}</td>
            <td>${ell.angleDeg.toFixed(1)}°</td>
            <td>${ell.area.toFixed(3)}</td>
        `;

        tr.addEventListener('click', () => {
            this.pause();
            if (this.selectedRecordIndex === idx) {
                this.selectedRecordIndex = -1;
                tr.classList.remove('selected');
            } else {
                this.selectedRecordIndex = idx;
                Array.from(this.historyBody.children).forEach(r => r.classList.remove('selected'));
                tr.classList.add('selected');
            }
            this.redrawCanvas(null);
        });

        this.historyBody.appendChild(tr);
        const wrapper = this.historyBody.parentElement;
        wrapper.scrollTop = wrapper.scrollHeight;
    }

redrawCanvas(currentCandidate) {
    const selectedEll = (this.selectedRecordIndex >= 0 && this.records[this.selectedRecordIndex])
        ? this.records[this.selectedRecordIndex].ellipsoid
        : null;

    // Если выбрана строка в истории — считаем для неё, иначе — для последнего рекорда
    const targetEll = selectedEll || this.bestVisualEllipsoid;
    const idealResult = IdealEllipseCalculator.compute(
        this.problemSelect.value,
        this.points,
        targetEll
    );

    this.updateIdealMetrics(idealResult);
    this.renderer.render(this.points, currentCandidate, this.bestVisualEllipsoid, selectedEll, idealResult);
}

updateIdealMetrics(res) {
    const elPts    = document.getElementById('idealPoints');
    const elCenter = document.getElementById('idealCenter');
    const elAngle  = document.getElementById('idealAngle');
    const elAxes   = document.getElementById('idealAxes');
    const elArea   = document.getElementById('idealArea');

    if (!res || !res.ready) {
        elPts.textContent = (res && res.required > 0)
            ? `на границе ${res.found} из ${res.required}`
            : '—';
        elCenter.textContent = '—';
        elAngle.textContent = '—';
        elAxes.textContent = '—';
        elArea.textContent = '—';
        return;
    }

    const e = res.ellipse;
    elPts.textContent = res.supportPoints
        .map(p => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)})`)
        .join(' ');
    elCenter.textContent = `(${e.centerX.toFixed(3)}, ${e.centerY.toFixed(3)})`;
    elAngle.textContent = `${e.angleDeg.toFixed(2)}°`;
    elAxes.textContent = `(${e.semiAxisA.toFixed(4)}, ${e.semiAxisB.toFixed(4)})`;
    elArea.textContent = e.area.toFixed(4);
}

    exportToCsv() {
        const source = this.allSteps.length > 0 ? this.allSteps : this.records;
        if (source.length === 0) {
            this.setStatus('Нет данных для сохранения.');
            return;
        }

        let csv = '\uFEFFИтерация;Тип;Центр X;Центр Y;Полуось a;Полуось b;Угол (град);Площадь S\r\n';
        for (const item of source) {
            const e = item.ellipsoid;
            const row = [
                item.iter,
                item.type || 'Рекорд',
                e.centerX.toFixed(5).replace('.', ','),
                e.centerY.toFixed(5).replace('.', ','),
                e.semiAxisA.toFixed(5).replace('.', ','),
                e.semiAxisB.toFixed(5).replace('.', ','),
                e.angleDeg.toFixed(3).replace('.', ','),
                e.area.toFixed(5).replace('.', ',')
            ].join(';');
            csv += row + '\r\n';
        }

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `VK_Ellipsoid_2D_${this.problemSelect.value}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        this.setStatus(`Сохранено ${source.length} записей в CSV для Excel.`);
    }

    updateMetrics(snap) {
        const elIter      = document.getElementById('valIter');
        const elDeltaArea = document.getElementById('valDeltaArea');
        const elState     = document.getElementById('valState');
        const elCenter    = document.getElementById('valCenter');
        const elAngle     = document.getElementById('valAngle');
        const elBest      = document.getElementById('valBest');
        const elArea      = document.getElementById('valArea');

        if (!snap) {
            elIter.textContent = '0';
            elDeltaArea.textContent = '—';
            elState.textContent = '—';
            elCenter.textContent = '—';
            elAngle.textContent = '—';
            elBest.textContent = '—';
            elArea.textContent = '—';
            return;
        }

        elIter.textContent = snap.iteration;
        if (snap.iteration === 0) {
            elState.textContent = 'Начальный круг';
        } else {
            elState.textContent = snap.isFeasible ? 'Внутри многогранника' : 'Отсечение (вне области)';
        }

        const best = this.bestVisualEllipsoid;
        if (best) {
            elCenter.textContent = `(${best.centerX.toFixed(3)}, ${best.centerY.toFixed(3)})`;
            elAngle.textContent = `${best.angleDeg.toFixed(2)}°`;
            elBest.textContent = `(${best.semiAxisA.toFixed(4)}, ${best.semiAxisB.toFixed(4)})`;
            elArea.textContent = best.area.toFixed(4);
            elDeltaArea.textContent = this.lastAreaDrop !== null
                ? `-${this.lastAreaDrop.toExponential(3)}`
                : 'первый рекорд';
        } else {
            elCenter.textContent = 'пока не найден';
            elAngle.textContent = '—';
            elBest.textContent = 'пока не найден';
            elArea.textContent = '—';
            elDeltaArea.textContent = '—';
        }
    }

    setStatus(text) {
        document.getElementById('statusBox').textContent = text;
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
