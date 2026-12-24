# VK_Ellipsoid — Minimum Volume Enclosing Ellipsoids (2D, 3D, ND)
**Live Demo (run directly in your browser):**  
👉 **<a href="https://vkhort.github.io/VK_Ellipsoid/" target="_blank" rel="noopener noreferrer">Launch VK_Ellipsoid</a>**

Interactive browser-based software suite implementing the **Ellipsoid Method (convex optimization)** for constructing minimum-volume enclosing ellipses and ellipsoids (Löwner–John ellipsoids) around finite point sets in \(\mathbb{R}^n\) (\(n = 2 \dots 6\)), paired with analytical **Steiner Ellipsoid** computation on selected boundary support points.

> **Language:** English | [Русский](README_RU.md)

---

| 2D Simulator (\(q = 2 \dots 5\)) | 3D Model (\(q = 3 \dots 9\)) | nD Solver (\(n = 4 \dots 6\)) |
| :---: | :---: | :---: |
| ![2D](docs/preview_2d.png) | ![3D](docs/preview_3d.png) | ![ND](docs/preview_nd.png) |

## Project Structure

```text
VK_Ellipsoid/
├── index.html             # Landing page with language switcher (EN / RU)
├── method.html            # Mathematical formulation, formulas & references
├── README.md              # Repository documentation (English)
├── README_RU.md           # Repository documentation (Russian)
├── docs/                  # Media previews & video demos
├── vk_ellipsoid_2d/       # 2D plane simulator (q = 2 … 5) + Steiner ellipse + Excel macro
├── vk_ellipsoid_3d/       # 3D translucent model (q = 3 … 9) + 3 orthogonal views + Steiner 3D
└── vk_ellipsoid_nd/       # General nD solver (n = 4 … 6, up to q = 27) + 4 projections + Steiner nD
```

## Key Features

* **Four Formulations per Dimension:**
  1. Axis-aligned, centered at origin ($q = n$)
  2. Arbitrary rotation, centered at origin ($q = \frac{n(n+1)}{2}$)
  3. Axis-aligned with shifted center ($q = 2n$)
  4. General ellipsoid with arbitrary rotation and center ($q = \frac{n(n+1)}{2} + n$)
* **Steiner Ellipsoid for Selected Points:** Automatically identifies maximally spread active support points near the ellipsoid boundary and computes the exact analytical Steiner ellipse/ellipsoid for real-time visual and numerical comparison.
* **Unified Interface & Excel Export:** Synchronized coordinate table editor, full iteration history with playback, and one-click `.csv` export formatted for Microsoft Excel.
* **Zero External Dependencies:** Pure modular JavaScript (ES6 Modules) and HTML5 Canvas — runs directly in any modern browser or via **GitHub Pages**.

## Quick Start

* **Online (GitHub Pages):** Open [Launch VK_Ellipsoid](https://github.io) directly in your browser.
* **Locally:** Open the repository folder in VS Code and launch `index.html` using the **Live Server** extension.

## References

1. *On the Construction of Ellipsoids of Extremal Volume* // Izvestiya AN SSSR. Ser. Tekhnicheskaya Kibernetika (Soviet Journal of Computer and Systems Sciences), 1987, No. 4, pp. 60–65. (In Russian).
2. Khort, V. N. *Extended Abstract of Candidate’s Dissertation in Physics and Mathematics (01.01.07 — Computational Mathematics)*. Moscow, 1988. (In Russian).