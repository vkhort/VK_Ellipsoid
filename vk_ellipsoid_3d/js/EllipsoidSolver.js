import { Vector } from './Vector.js';
import { Matrix } from './Matrix.js';

export class EllipsoidSolver {
    constructor(tolerance = 1e-10, maxIterations = 3000) {
        this.tolerance = tolerance;
        this.maxIterations = maxIterations;
        this.problem = null;
        this.resetState();
    }

    resetState() {
        this.iteration = 0;
        this.x = null;
        this.H = null;
        this.hasFeasible = false;
        this.bestX = null;
        this.bestObj = -Infinity;
        this.isConverged = false;
        this.lastOracle = null;
    }

    init(problem) {
        this.problem = problem;
        this.resetState();
        const q = problem.getDimension();
        this.x = new Vector(q);
        this.H = new Matrix(q, q);
        problem.getInitialEllipsoid(this.x, this.H);
    }

    step() {
        if (!this.problem || this.isConverged) {
            return this.getSnapshot();
        }

        const q = this.problem.getDimension();
        const dq = Number(q);
        const stepFactor = 1.0 / (dq + 1.0);
        const rankFactor = 2.0 / (dq + 1.0);
        const scaleFactor = (dq * dq) / (dq * dq - 1.0);

        const oracle = this.problem.evaluateOracle(this.x);
        this.lastOracle = oracle;

        if (oracle.isFeasible) {
            if (!this.hasFeasible || oracle.objectiveValue > this.bestObj) {
                this.hasFeasible = true;
                this.bestObj = oracle.objectiveValue;
                this.bestX = this.x.clone();
            }
        }

        const snapshot = this.getSnapshot();

        const Hg = this.H.multiply(oracle.cutNormal);
        const gHg = oracle.cutNormal.dot(Hg);

        if (gHg <= 0.0 || this.iteration >= this.maxIterations) {
            this.isConverged = true;
            snapshot.isConverged = true;
            return snapshot;
        }

        const stepNorm = Math.sqrt(gHg);
        if (oracle.isFeasible && stepNorm < this.tolerance) {
            this.isConverged = true;
            snapshot.isConverged = true;
            return snapshot;
        }

        const gTilde = Hg.scale(1.0 / stepNorm);

        this.x = this.x.sub(gTilde.scale(stepFactor));
        this.H.rankOneUpdate(-rankFactor, gTilde);
        this.H.scale(scaleFactor);
        this.iteration++;

        return snapshot;
    }

    getSnapshot() {
        return {
            iteration: this.iteration,
            currentPoint: this.x ? this.x.clone() : null,
            isFeasible: this.lastOracle ? this.lastOracle.isFeasible : false,
            hasFeasible: this.hasFeasible,
            bestPoint: this.bestX ? this.bestX.clone() : null,
            isConverged: this.isConverged
        };
    }
}
