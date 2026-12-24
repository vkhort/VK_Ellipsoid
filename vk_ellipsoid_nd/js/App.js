import { AxisAlignedEllipsoidNDProblem } from './AxisAlignedEllipsoidNDProblem.js';
import { CenteredRotatedEllipsoidNDProblem } from './CenteredRotatedEllipsoidNDProblem.js';
import { ShiftedAxisEllipsoidNDProblem } from './ShiftedAxisEllipsoidNDProblem.js';
import { GeneralEllipsoidNDProblem } from './GeneralEllipsoidNDProblem.js';
import { EllipsoidSolver } from './EllipsoidSolver.js';
import { CanvasNDRenderer } from './CanvasNDRenderer.js';
import { SteinerEllipsoidNDCalculator } from './SteinerEllipsoidNDCalculator.js';

class AppND {
    constructor() {
        this.renderers = [
            new CanvasNDRenderer(document.getElementById('canvas0'), 10),
            new CanvasNDRenderer(document.getElementById('canvas1'), 10),
            new CanvasNDRenderer(document.getElementById('canvas2'), 10),
            new CanvasNDRenderer(document.getElementById('canvas3'), 10)
        ];

        this.solver = new EllipsoidSolver(1e-8, 8000);
        this.problem = null;

        this.n = 4;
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
        this.onDimensionChanged();
    }

    bindUI() {
        this.dimSelect = document.getElementById('dimSelect');
        this.problemSelect = document.getElementById('problemSelect');
        this.btnPlayPause = document.getElementById('btnPlayPause');
        this.btnStep = document.getElementById('btnStep');
        this.btnReset = document.getElementById('btnReset');
        this.btnApplyPoints = document.getElementById('btnApplyPoints');
        this.btnRandomPoints = document.getElementById('btnRandomPoints');
        this.btnExportCsv = document.getElementById('btnExportCsv');

        this.speedSlider = document.getElementById('speedSlider');
        this.speedValue = document.getElementById('speedValue');
        this.pointsInput = document.getElementById('pointsInput');

        this.tabPoints = document.getElementById('tabPoints');
        this.tabHistory = document.getElementById('tabHistory');
        this.panePoints = document.getElementById('panePoints');
        this.paneHistory = document.getElementById('paneHistory');
        this.historyBody = document.getElementById('historyBody');

        this.axisSelectors = [
            { i: document.getElementById('selAxis0I'), j: document.getElementById('selAxis0J') },
            { i: document.getElementById('selAxis1I'), j: document.getElementById('selAxis1J') },
            { i: document.getElementById('selAxis2I'), j: document.getElementById('selAxis2J') },
            { i: document.getElementById('selAxis3I'), j: document.getElementById('selAxis3J') }
        ];

        this.axisSelectors.forEach((pair, idx) => {
            const onAxisChange = () => {
                this.renderers[idx].setAxes(Number(pair.i.value), Number(pair.j.value));
                this.redrawAllCanvases(null);
            };
            pair.i.addEventListener('change', onAxisChange);
            pair.j.addEventListener('change', onAxisChange);
        });

        this.tabPoints.addEventListener('click', () => this.switchTab('points'));
        this.tabHistory.addEventListener('click', () => this.switchTab('history'));

        this.dimSelect.addEventListener('change', () => this.onDimensionChanged());
        this.problemSelect.addEventListener('change', () => this.resetSearch());

        this.btnPlayPause.addEventListener('click', () => this.togglePlay());
        this.btnStep.addEventListener('click', () => {
            this.pause();
            this.doStep();
        });
        this.btnReset.addEventListener('click', () => this.resetSearch());
        this.btnApplyPoints.addEventListener('click', () => this.parsePointsFromTextarea());
        this.btnRandomPoints.addEventListener('click', () => this.generateRandomCloud());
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

    onDimensionChanged() {
        this.n = Number(this.dimSelect.value);

        // Обновляем списки осей X1..Xn над всеми 4 окнами проекций
        const defaultPairs = new Array(
            new Array(0, 1),
            new Array(0, Math.min(2, this.n - 1)),
            new Array(1, Math.min(2, this.n - 1)),
            new Array(Math.min(2, this.n - 1), Math.min(3, this.n - 1))
        );

        this.axisSelectors.forEach((pair, idx) => {
            pair.i.innerHTML = '';
            pair.j.innerHTML = '';
            for (let ax = 0; ax < this.n; ax++) {
                const optI = new Option(`X${ax + 1}`, ax);
                const optJ = new Option(`X${ax + 1}`, ax);
                pair.i.add(optI);
                pair.j.add(optJ);
            }
            const defI = defaultPairs[idx][0];
            const defJ = defaultPairs[idx][1] === defI ? (defI + 1) % this.n : defaultPairs[idx][1];
            pair.i.value = defI;
            pair.j.value = defJ;
            this.renderers[idx].setAxes(defI, defJ);
        });

        this.generateRandomCloud();
    }

    generateRandomCloud() {
        // Генерируем наклонное облако из (2n + 3) точек со смещённым центром в диапазоне [-9, 9]
        const count = 2 * this.n + 3;
        const center = new Float64Array(this.n);
        for (let k = 0; k < this.n; k++) {
            center[k] = (Math.random() - 0.5) * 4.0;
        }

        // Главный вектор вытянутости облака
        const dir = new Float64Array(this.n);
        let norm = 0.0;
        for (let k = 0; k < this.n; k++) {
            dir[k] = Math.random() - 0.5;
            norm += dir[k] * dir[k];
        }
        norm = Math.sqrt(norm) || 1.0;
        for (let k = 0; k < this.n; k++) dir[k] /= norm;

        const pts = [];
        for (let i = 0; i < count; i++) {
            const p = new Float64Array(this.n);
            const along = (Math.random() * 2.0 - 1.0) * 6.5;
            for (let k = 0; k < this.n; k++) {
                const perp = (Math.random() * 2.0 - 1.0) * 2.5;
                let val = center[k] + along * dir[k] + perp;
                val = Math.max(-9.5, Math.min(9.5, val));
                p[k] = Math.round(val * 100) / 100;
            }
            pts.push(p);
        }

        this.points = pts;
        this.syncTextareaFromPoints();
        this.resetSearch();
    }

    syncTextareaFromPoints() {
        const lines = this.points.map(p =>
            Array.from(p).map(v => v.toFixed(2)).join('; ')
        );
        this.pointsInput.value = lines.join('\n');
    }

    parsePointsFromTextarea() {
        const rawLines = this.pointsInput.value.split(/\r?\n/);
        const parsed = [];

        for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
            const line = rawLines[lineIdx].trim();
            if (!line) continue;

            const tokens = line.split(/[;\s\t]+/).filter(t => t.length > 0);
            if (tokens.length !== this.n) {
                this.setStatus(`Ошибка в строке ${lineIdx + 1}: ожидается ${this.n} чисел, найдено ${tokens.length}.`);
                return;
            }

            const coords = new Float64Array(this.n);
            for (let k = 0; k < this.n; k++) {
                const num = parseFloat(tokens[k].replace(',', '.'));
                if (!Number.isFinite(num) || Math.abs(num) > 10.0) {
                    this.setStatus(`Ошибка в строке ${lineIdx + 1}: координаты должны быть числами от -10 до 10.`);
                    return;
                }
                coords[k] = num;
            }
            parsed.push(coords);
        }

        this.points = parsed;
        this.resetSearch();
    }
    createProblemInstance() {
        const mode = this.problemSelect.value;
        switch (mode) {
            case 'axis_centered': return new AxisAlignedEllipsoidNDProblem(this.n, this.points);
            case 'rot_centered':  return new CenteredRotatedEllipsoidNDProblem(this.n, this.points);
            case 'axis_shifted':  return new ShiftedAxisEllipsoidNDProblem(this.n, this.points);
            case 'general':
            default:              return new GeneralEllipsoidNDProblem(this.n, this.points);
        }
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
        document.getElementById('valQ').textContent = this.problem.getDimension().toString();

        if (!this.problem.isValid()) {
            this.lastSnapshot = null;
            this.setStatus(`Недостаточно точек для размерности n = ${this.n}.`);
            this.updateMetrics(null);
            this.redrawAllCanvases(null);
            return;
        }

        this.solver.init(this.problem);
        this.lastSnapshot = this.solver.getSnapshot();
        this.setStatus(`Готов к поиску (n = ${this.n}, q = ${this.problem.getDimension()}).`);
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
        for (let k = 0; k < ell.n; k++) {
            if (ell.semiAxes[k] > 60.0 || ell.semiAxes[k] <= 1e-9) return false;
        }
        return true;
    }

    cloneEllipsoid(ell) {
        return {
            n: ell.n,
            center: new Float64Array(ell.center),
            semiAxes: new Float64Array(ell.semiAxes),
            covMatrix: ell.covMatrix,
            volume: ell.volume
        };
    }

    processAndRender() {
        if (!this.lastSnapshot) {
            this.updateMetrics(null);
            this.redrawAllCanvases(null);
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
                this.bestVisualEllipsoid = this.cloneEllipsoid(boundaryCandidate);
                recordUpdated = true;
            }
        }

        const solverBest = this.problem.decodeSolution(this.lastSnapshot.bestPoint);
        if (this.isValidVisualEllipsoid(solverBest)) {
            if (!this.bestVisualEllipsoid || solverBest.volume < this.bestVisualEllipsoid.volume - 1e-6) {
                if (this.bestVisualEllipsoid) {
                    this.lastVolumeDrop = this.bestVisualEllipsoid.volume - solverBest.volume;
                }
                this.bestVisualEllipsoid = this.cloneEllipsoid(solverBest);
                recordUpdated = true;
            }
        }

        if (boundaryCandidate && this.isValidVisualEllipsoid(boundaryCandidate)) {
            this.allSteps.push({
                iter: this.lastSnapshot.iteration,
                type: recordUpdated ? 'Рекорд (Зелёный)' : 'Кандидат (Оранжевый)',
                ellipsoid: this.cloneEllipsoid(boundaryCandidate)
            });
        }

        if (recordUpdated && this.bestVisualEllipsoid) {
            this.addRecordRow(this.lastSnapshot.iteration, this.bestVisualEllipsoid);
        }

        this.updateMetrics(this.lastSnapshot);
        this.redrawAllCanvases(boundaryCandidate);
    }

    addRecordRow(iter, ell) {
        const idx = this.records.length;
        this.records.push({ iter, ellipsoid: this.cloneEllipsoid(ell) });
        document.getElementById('recordCount').textContent = this.records.length.toString();

        const axesStr = Array.from(ell.semiAxes).map(v => v.toFixed(2)).join('; ');
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${iter}</td>
            <td>(${axesStr})</td>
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
            this.redrawAllCanvases(null);
        });

        this.historyBody.appendChild(tr);
        const wrapper = this.historyBody.parentElement;
        wrapper.scrollTop = wrapper.scrollHeight;
    }

    redrawAllCanvases(currentCandidate) {
        const selectedEll = (this.selectedRecordIndex >= 0 && this.records[this.selectedRecordIndex])
            ? this.records[this.selectedRecordIndex].ellipsoid
            : null;

        let steinerResult = null;
        try {
            const targetEll = selectedEll || this.bestVisualEllipsoid;
            steinerResult = SteinerEllipsoidNDCalculator.compute(
                this.n,
                this.problemSelect.value,
                this.points,
                targetEll
            );
            this.updateSteinerMetrics(steinerResult);
        } catch (err) {
            console.warn('SteinerEllipsoidND error:', err);
            this.updateSteinerMetrics(null);
        }

        for (const r of this.renderers) {
            r.render(this.points, currentCandidate, this.bestVisualEllipsoid, selectedEll, steinerResult);
        }
    }

    updateSteinerMetrics(res) {
        const elPts    = document.getElementById('steinerPoints');
        const elCenter = document.getElementById('steinerCenter');
        const elAxes   = document.getElementById('steinerAxes');
        const elVol    = document.getElementById('steinerVolume');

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
        elPts.textContent = res.supportItems.map(it => `#${it.index}`).join(', ');
        elCenter.textContent = '(' + Array.from(e.center).map(v => v.toFixed(2)).join(', ') + ')';
        elAxes.textContent   = '(' + Array.from(e.semiAxes).map(v => v.toFixed(3)).join(', ') + ')';
        elVol.textContent    = e.volume.toFixed(4);
    }

    exportToCsv() {
        const source = this.allSteps.length > 0 ? this.allSteps : this.records;
        if (source.length === 0) {
            this.setStatus('Нет данных для сохранения.');
            return;
        }

        const headers = ['Итерация', 'Тип'];
        for (let k = 0; k < this.n; k++) headers.push(`Центр X${k + 1}`);
        for (let k = 0; k < this.n; k++) headers.push(`Полуось a${k + 1}`);
        headers.push(`Гиперобъём V_${this.n}`);

        let csv = '\uFEFF' + headers.join(';') + '\r\n';
        for (const item of source) {
            const e = item.ellipsoid;
            const row = [item.iter, item.type || 'Рекорд'];
            for (let k = 0; k < this.n; k++) row.push(e.center[k].toFixed(5).replace('.', ','));
            for (let k = 0; k < this.n; k++) row.push(e.semiAxes[k].toFixed(5).replace('.', ','));
            row.push(e.volume.toFixed(5).replace('.', ','));
            csv += row.join(';') + '\r\n';
        }

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `VK_Ellipsoid_${this.n}D_${this.problemSelect.value}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        this.setStatus(`Сохранено ${source.length} записей в CSV для Excel.`);
    }

    updateMetrics(snap) {
        const elIter      = document.getElementById('valIter');
        const elDeltaVol  = document.getElementById('valDeltaVol');
        const elCenter    = document.getElementById('valCenter');
        const elAxes      = document.getElementById('valAxes');
        const elVolume    = document.getElementById('valVolume');

        if (!snap) {
            elIter.textContent = '0';
            elDeltaVol.textContent = '—';
            elCenter.textContent = '—';
            elAxes.textContent = '—';
            elVolume.textContent = '—';
            return;
        }

        elIter.textContent = snap.iteration;
        const best = this.bestVisualEllipsoid;
        if (best) {
            elCenter.textContent = '(' + Array.from(best.center).map(v => v.toFixed(2)).join(', ') + ')';
            elAxes.textContent   = '(' + Array.from(best.semiAxes).map(v => v.toFixed(3)).join(', ') + ')';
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
    window.appND = new AppND();
});
