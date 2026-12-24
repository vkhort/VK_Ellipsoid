import { AxisAlignedEllipsoid3DProblem } from './AxisAlignedEllipsoid3DProblem.js';
import { CenteredRotatedEllipsoid3DProblem } from './CenteredRotatedEllipsoid3DProblem.js';
import { ShiftedAxisEllipsoid3DProblem } from './ShiftedAxisEllipsoid3DProblem.js';
import { GeneralEllipsoid3DProblem } from './GeneralEllipsoid3DProblem.js';
import { EllipsoidSolver } from './EllipsoidSolver.js';
import { Canvas3DRenderer } from './Canvas3DRenderer.js';
import { Projection2DView } from './Projection2DView.js';
import { IdealEllipsoid3DCalculator } from './IdealEllipsoid3DCalculator.js';

class App3D {
    constructor() {
        this.canvas = document.getElementById('sceneCanvas');
        this.renderer = new Canvas3DRenderer(this.canvas, 10);
        this.projViews = new Array(
            new Projection2DView(document.getElementById('projXY'), 0, 1, 'X', 'Y', 10),
            new Projection2DView(document.getElementById('projXZ'), 0, 2, 'X', 'Z', 10),
            new Projection2DView(document.getElementById('projYZ'), 1, 2, 'Y', 'Z', 10)
        );

        this.solver = new EllipsoidSolver(1e-8, 6000);
        this.problem = null;

        this.points = [];
        this.isRunning = false;
        this.timerId = null;
        this.lastSnapshot = null;

        this.bestVisualEllipsoid = null;
        this.lastVolumeDrop = null;

        this.records = [];
        this.allSteps = [];
        this.selectedRecordIndex = -1;

        this.bindUI();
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
        const z = parseFloat(document.getElementById('inZ').value);

        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
            this.setStatus('Введите корректные числа X, Y и Z.');
            return;
        }
        if (Math.abs(x) > 10 || Math.abs(y) > 10 || Math.abs(z) > 10) {
            this.setStatus('Координаты должны быть в диапазоне [-10; 10].');
            return;
        }

        this.points.push({ x, y, z });
        document.getElementById('inX').value = '';
        document.getElementById('inY').value = '';
        document.getElementById('inZ').value = '';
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
                <td>${p.z.toFixed(2)}</td>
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

    createProblemInstance() {
        const mode = this.problemSelect.value;
        switch (mode) {
            case 'axis_centered': return new AxisAlignedEllipsoid3DProblem(this.points);
            case 'rot_centered':  return new CenteredRotatedEllipsoid3DProblem(this.points);
            case 'axis_shifted':  return new ShiftedAxisEllipsoid3DProblem(this.points);
            case 'general':
            default:              return new GeneralEllipsoid3DProblem(this.points);
        }
    }

    loadPreset() {
        // Вытянутое наклонное облако из 8 точек со смещённым центром в районе (1.5, 1.0, 1.0)
        this.points = [
            { x: -3.0, y: -2.0, z: -1.5 },
            { x:  6.0, y:  4.0, z:  3.5 },
            { x:  0.5, y:  3.5, z:  0.0 },
            { x:  2.5, y: -1.5, z:  2.0 },
            { x:  1.0, y:  0.5, z:  4.5 },
            { x:  2.0, y:  1.5, z: -2.5 },
            { x: -1.0, y:  2.0, z:  1.5 },
            { x:  4.0, y:  0.0, z:  0.5 }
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
        this.lastVolumeDrop = null;
        this.records = [];
        this.allSteps = [];
        this.selectedRecordIndex = -1;
        this.historyBody.innerHTML = '';
        document.getElementById('recordCount').textContent = '0';

        this.problem = this.createProblemInstance();

        if (!this.problem.isValid()) {
            this.lastSnapshot = null;
            this.setStatus('Недостаточно некомпланарных точек для выбранной 3D-задачи.');
            this.updateMetrics(null);
            this.updateIdealMetrics(null); this.redrawCanvas(null);
            return;
        }

        this.solver.init(this.problem);
        this.lastSnapshot = this.solver.getSnapshot();
        this.setStatus(`Готов к запуску (размерность q = ${this.problem.getDimension()}).`);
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
        if (!ell || !Number.isFinite(ell.volume)) return false;
        if (!ell.axes || ell.axes.length < 3) return false;

        const a2 = ell.semiAxisA * ell.semiAxisA;
        const b2 = ell.semiAxisB * ell.semiAxisB;
        const c2 = ell.semiAxisC * ell.semiAxisC;
        const e0 = ell.axes[0], e1 = ell.axes[1], e2 = ell.axes[2];

        for (const p of this.points) {
            const dx = p.x - ell.center.x;
            const dy = p.y - ell.center.y;
            const dz = p.z - ell.center.z;

            const u = dx * e0[0] + dy * e0[1] + dz * e0[2];
            const v = dx * e1[0] + dy * e1[1] + dz * e1[2];
            const w = dx * e2[0] + dy * e2[1] + dz * e2[2];

            if ((u * u) / a2 + (v * v) / b2 + (w * w) / c2 > 1.0001) {
                return false;
            }
        }
        return true;
    }

    processAndRender() {
        if (!this.lastSnapshot) {
            this.updateMetrics(null);
            this.updateIdealMetrics(null); this.redrawCanvas(null);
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
            if (!this.bestVisualEllipsoid || boundaryCandidate.volume < this.bestVisualEllipsoid.volume - 1e-6) {
                if (this.bestVisualEllipsoid) {
                    this.lastVolumeDrop = this.bestVisualEllipsoid.volume - boundaryCandidate.volume;
                }
                this.bestVisualEllipsoid = boundaryCandidate;
                recordUpdated = true;
            }
        }

        const solverBest = this.problem.decodeSolution(this.lastSnapshot.bestPoint);
        if (this.isValidVisualEllipsoid(solverBest)) {
            if (!this.bestVisualEllipsoid || solverBest.volume < this.bestVisualEllipsoid.volume - 1e-6) {
                if (this.bestVisualEllipsoid) {
                    this.lastVolumeDrop = this.bestVisualEllipsoid.volume - solverBest.volume;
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
            <td>(${ell.center.x.toFixed(1)},${ell.center.y.toFixed(1)},${ell.center.z.toFixed(1)})</td>
            <td>${ell.semiAxisA.toFixed(2)}</td>
            <td>${ell.semiAxisB.toFixed(2)}</td>
            <td>${ell.semiAxisC.toFixed(2)}</td>
            <td>${ell.volume.toFixed(2)}</td>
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

        let idealResult = null;
        let idealEll = null;
        try {
            const targetEll = selectedEll || this.bestVisualEllipsoid;
            idealResult = IdealEllipsoid3DCalculator.compute(
                this.problemSelect.value,
                this.points,
                targetEll
            );
            this.updateIdealMetrics(idealResult);
            idealEll = (idealResult && idealResult.ready) ? idealResult.ellipsoid : null;
        } catch (err) {
            console.warn('IdealEllipsoid3D error:', err);
            this.updateIdealMetrics(null);
        }

        this.renderer.render(this.points, currentCandidate, this.bestVisualEllipsoid, selectedEll, idealResult);
        for (const pv of this.projViews) {
            pv.render(this.points, currentCandidate, this.bestVisualEllipsoid, selectedEll, idealEll);
        }
    }

    updateIdealMetrics(res) {
        const elPts    = document.getElementById('idealPoints');
        const elCenter = document.getElementById('idealCenter');
        const elAxes   = document.getElementById('idealAxes');
        const elVol    = document.getElementById('idealVolume');

        if (!res || !res.ready) {
            elPts.textContent = (res && res.required > 0)
                ? `на границе ${res.found} из ${res.required}`
                : '—';
            elCenter.textContent = '—';
            elAxes.textContent = '—';
            elVol.textContent = '—';
            return;
        }

        const e = res.ellipsoid;
        elPts.textContent = res.supportPoints
            .map(p => `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`)
            .join('  ');
        elCenter.textContent = `(${e.center.x.toFixed(2)}, ${e.center.y.toFixed(2)}, ${e.center.z.toFixed(2)})`;
        elAxes.textContent = `(${e.semiAxisA.toFixed(3)}, ${e.semiAxisB.toFixed(3)}, ${e.semiAxisC.toFixed(3)})`;
        elVol.textContent = e.volume.toFixed(3);
    }


    exportToCsv() {
        const source = this.allSteps.length > 0 ? this.allSteps : this.records;
        if (source.length === 0) {
            this.setStatus('Нет данных для сохранения.');
            return;
        }

        let csv = '\uFEFFИтерация;Тип;Центр X;Центр Y;Центр Z;Полуось a;Полуось b;Полуось c;Объём V\r\n';
        for (const item of source) {
            const e = item.ellipsoid;
            const row = [
                item.iter,
                item.type || 'Рекорд',
                e.center.x.toFixed(5).replace('.', ','),
                e.center.y.toFixed(5).replace('.', ','),
                e.center.z.toFixed(5).replace('.', ','),
                e.semiAxisA.toFixed(5).replace('.', ','),
                e.semiAxisB.toFixed(5).replace('.', ','),
                e.semiAxisC.toFixed(5).replace('.', ','),
                e.volume.toFixed(5).replace('.', ',')
            ].join(';');
            csv += row + '\r\n';
        }

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `VK_Ellipsoid_3D_${this.problemSelect.value}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        this.setStatus(`Сохранено ${source.length} записей в CSV для Excel.`);
    }

    updateMetrics(snap) {
        const elIter     = document.getElementById('valIter');
        const elDeltaVol = document.getElementById('valDeltaVol');
        const elState    = document.getElementById('valState');
        const elCenter   = document.getElementById('valCenter');
        const elAxes     = document.getElementById('valAxes');
        const elVolume   = document.getElementById('valVolume');

        if (!snap) {
            elIter.textContent = '0';
            elDeltaVol.textContent = '—';
            elState.textContent = '—';
            elCenter.textContent = '—';
            elAxes.textContent = '—';
            elVolume.textContent = '—';
            return;
        }

        elIter.textContent = snap.iteration;
        if (snap.iteration === 0) {
            elState.textContent = 'Начальный шар';
        } else {
            elState.textContent = snap.isFeasible ? 'Внутри многогранника' : 'Отсечение (вне области)';
        }

        const best = this.bestVisualEllipsoid;
        if (best) {
            elCenter.textContent = `(${best.center.x.toFixed(2)}, ${best.center.y.toFixed(2)}, ${best.center.z.toFixed(2)})`;
            elAxes.textContent = `(${best.semiAxisA.toFixed(3)}, ${best.semiAxisB.toFixed(3)}, ${best.semiAxisC.toFixed(3)})`;
            elVolume.textContent = best.volume.toFixed(4);
            elDeltaVol.textContent = this.lastVolumeDrop !== null
                ? `-${this.lastVolumeDrop.toExponential(3)}`
                : 'первый рекорд';
        } else {
            elCenter.textContent = 'пока не найден';
            elAxes.textContent = 'пока не найден';
            elVolume.textContent = '—';
            elDeltaVol.textContent = '—';
        }
    }

    setStatus(text) {
        document.getElementById('statusBox').textContent = text;
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.app3d = new App3D();
});
