import { AxisAlignedEllipseProblem } from './AxisAlignedEllipseProblem.js';
import { ShiftedAxisEllipseProblem } from './ShiftedAxisEllipseProblem.js';
import { CenteredRotatedEllipseProblem } from './CenteredRotatedEllipseProblem.js';
import { GeneralEllipse2DProblem } from './GeneralEllipse2DProblem.js';
import { EllipsoidSolver } from './EllipsoidSolver.js';
import { CanvasRenderer } from './CanvasRenderer.js';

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

        this.bestVisualEllipse = null;
        this.lastAreaDrop = null;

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
        this.btnExportCsv = document.getElementById('btnExportCsv');
        this.speedSlider = document.getElementById('speedSlider');
        this.speedValue = document.getElementById('speedValue');
        this.historyBody = document.getElementById('historyBody');

        this.problemSelect.addEventListener('change', () => this.resetSearch());
        this.btnPlayPause.addEventListener('click', () => this.togglePlay());
        this.btnStep.addEventListener('click', () => {
            this.pause();
            this.doStep();
        });
        this.btnReset.addEventListener('click', () => this.resetSearch());
        this.btnPreset.addEventListener('click', () => this.loadPreset());
        this.btnClear.addEventListener('click', () => this.clearAll());
        this.btnExportCsv.addEventListener('click', () => this.exportToCsv());

        this.speedSlider.addEventListener('input', () => {
            this.speedValue.textContent = this.speedSlider.value;
            if (this.isRunning) {
                this.pause();
                this.play();
            }
        });

        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const mathPos = this.renderer.toMath(e.clientX - rect.left, e.clientY - rect.top);
            if (Math.hypot(mathPos.x, mathPos.y) <= 10.0) {
                this.points.push({
                    x: Math.round(mathPos.x * 10) / 10,
                    y: Math.round(mathPos.y * 10) / 10
                });
                this.resetSearch();
            } else {
                this.setStatus('Точка должна находиться внутри круга R = 10!');
            }
        });

        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();
            const mathPos = this.renderer.toMath(e.clientX - rect.left, e.clientY - rect.top);

            let minDist = 0.8;
            let removeIdx = -1;
            for (let i = 0; i < this.points.length; i++) {
                const d = Math.hypot(this.points[i].x - mathPos.x, this.points[i].y - mathPos.y);
                if (d < minDist) {
                    minDist = d;
                    removeIdx = i;
                }
            }
            if (removeIdx !== -1) {
                this.points.splice(removeIdx, 1);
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
        this.resetSearch();
    }

    clearAll() {
        this.points = [];
        this.resetSearch();
    }

    resetSearch() {
        this.pause();
        this.bestVisualEllipse = null;
        this.lastAreaDrop = null;
        this.records = [];
        this.allSteps = [];
        this.selectedRecordIndex = -1;
        this.historyBody.innerHTML = '';

        this.problem = this.createProblemInstance();

        if (!this.problem.isValid()) {
            this.lastSnapshot = null;
            this.setStatus('Недостаточно неколлинеарных точек для выбранной задачи.');
            this.updateMetrics(null);
            this.renderer.render(this.points, null, null, null);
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

    isValidVisualEllipse(ell) {
        if (!ell || !Number.isFinite(ell.area)) return false;
        if (ell.semiAxisA > 50.0 || ell.semiAxisB > 50.0) return false;

        const cosA = Math.cos(ell.angleRad);
        const sinA = Math.sin(ell.angleRad);
        const a2 = ell.semiAxisA * ell.semiAxisA;
        const b2 = ell.semiAxisB * ell.semiAxisB;

        for (const p of this.points) {
            const dx = p.x - ell.centerX;
            const dy = p.y - ell.centerY;
            const u =  dx * cosA + dy * sinA;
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

        if (this.isValidVisualEllipse(boundaryCandidate)) {
            if (!this.bestVisualEllipse || boundaryCandidate.area < this.bestVisualEllipse.area - 1e-7) {
                if (this.bestVisualEllipse) {
                    this.lastAreaDrop = this.bestVisualEllipse.area - boundaryCandidate.area;
                }
                this.bestVisualEllipse = boundaryCandidate;
                recordUpdated = true;
            }
        }

        const solverBest = this.problem.decodeSolution(this.lastSnapshot.bestPoint);
        if (this.isValidVisualEllipse(solverBest)) {
            if (!this.bestVisualEllipse || solverBest.area < this.bestVisualEllipse.area - 1e-7) {
                if (this.bestVisualEllipse) {
                    this.lastAreaDrop = this.bestVisualEllipse.area - solverBest.area;
                }
                this.bestVisualEllipse = solverBest;
                recordUpdated = true;
            }
        }

        if (boundaryCandidate) {
            this.allSteps.push({
                iter: this.lastSnapshot.iteration,
                type: recordUpdated ? 'Рекорд (Зелёный)' : 'Кандидат (Оранжевый)',
                ellipse: { ...boundaryCandidate }
            });
        }

        if (recordUpdated && this.bestVisualEllipse) {
            this.addRecordRow(this.lastSnapshot.iteration, this.bestVisualEllipse);
        }

        this.updateMetrics(this.lastSnapshot);
        this.redrawCanvas(boundaryCandidate);
    }

    addRecordRow(iter, ell) {
        const idx = this.records.length;
        const record = {
            iter: iter,
            ellipse: { ...ell }
        };
        this.records.push(record);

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
            ? this.records[this.selectedRecordIndex].ellipse
            : null;
        this.renderer.render(this.points, currentCandidate, this.bestVisualEllipse, selectedEll);
    }

    exportToCsv() {
        if (this.allSteps.length === 0) {
            this.setStatus('Нет данных — нечего сохранять.');
            return;
        }

        let csv = '\uFEFFИтерация;Тип;Центр X;Центр Y;Полуось a;Полуось b;Угол (град);Площадь S\r\n';
        for (const r of this.allSteps) {
            const e = r.ellipse;
            const row = [
                r.iter,
                r.type,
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
        // Добавляем исходные точки в столбцы J и K для построения на графике Excel
        const lines = csv.split('\r\n');
        lines[0] += ';;Точка X;Точка Y';
        for (let i = 0; i < this.points.length; i++) {
            const ptStr = `${this.points[i].x.toFixed(5).replace('.', ',')};${this.points[i].y.toFixed(5).replace('.', ',')}`;
            if (i + 1 < lines.length && lines[i + 1] !== '') {
                lines[i + 1] += ';;' + ptStr;
            } else {
                lines.push(';;;;;;;;;' + ptStr);
            }
        }
        csv = lines.join('\r\n');

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `VK_Ellipsoid_${this.problemSelect.value}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        this.setStatus(`Сохранено ${this.allSteps.length} шагов в CSV для Excel.`);
    }

    updateMetrics(snap) {
        const elIter      = document.getElementById('valIter');
        const elState     = document.getElementById('valState');
        const elCenter    = document.getElementById('valCenter');
        const elBest      = document.getElementById('valBest');
        const elAngle     = document.getElementById('valAngle');
        const elArea      = document.getElementById('valArea');
        const elDeltaArea = document.getElementById('valDeltaArea');

        if (!snap) {
            elIter.textContent = '0';
            elState.textContent = '—';
            elCenter.textContent = '—';
            elBest.textContent = '—';
            elAngle.textContent = '—';
            elArea.textContent = '—';
            elDeltaArea.textContent = '—';
            return;
        }

        elIter.textContent = snap.iteration;
        if (snap.iteration === 0) {
            elState.textContent = 'Начальный шар';
        } else {
            elState.textContent = snap.isFeasible ? 'Внутри многогранника' : 'Отсечение (вне области)';
        }

        const best = this.bestVisualEllipse;
        if (best) {
            elCenter.textContent = `(${best.centerX.toFixed(3)}, ${best.centerY.toFixed(3)})`;
            elBest.textContent = `(${best.semiAxisA.toFixed(4)}, ${best.semiAxisB.toFixed(4)})`;
            elAngle.textContent = `${best.angleDeg.toFixed(2)}°`;
            elArea.textContent = best.area.toFixed(4);
            elDeltaArea.textContent = this.lastAreaDrop !== null
                ? `-${this.lastAreaDrop.toExponential(3)}`
                : 'первый рекорд';
        } else {
            elCenter.textContent = 'пока не найден';
            elBest.textContent = 'пока не найден';
            elAngle.textContent = '—';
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
