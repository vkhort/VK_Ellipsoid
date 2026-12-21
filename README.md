# VK_Ellipsoid — Minimum Volume Enclosing Ellipsoids (2D, 3D, ND)
**Live Demo (run directly in your browser):**  
👉 **<a href="https://vkhort.github.io/VK_Ellipsoid/" target="_blank" rel="noopener noreferrer">Launch VK_Ellipsoid in a new tab</a>**

Interactive browser-based software suite implementing the **Ellipsoid Method (convex optimization)** for constructing minimum-volume enclosing ellipses and ellipsoids (Löwner–John ellipsoids) around finite point sets in \(\mathbb{R}^n\) (\(n = 2 \dots 6\)).

> **Language:** English | [Русский](README_RU.md)

---


| 2D Simulator ($q = 2 \dots 5$) | 3D Model ($q = 3 \dots 9$) | nD Solver ($n = 4 \dots 6$) |
| :---: | :---: | :---: |
| ![2D](docs/preview_2d.png) | ![3D](docs/preview_3d.png) | ![ND](docs/preview_nd.png) |

## Project Structure

```text
VK_Ellipsoid/
├── index.html             # Landing page with language switcher (EN / RU)
├── method.html            # Mathematical formulation, formulas & references
├── README.md              # Repository documentation (English)
├── README_RU.md           # Repository documentation (Russian)
├── docs/                  # Preview screenshots for README
├── vk_ellipsoid_2d/       # 2D plane simulator (q = 2 … 5) + Excel macro guide
├── vk_ellipsoid_3d/       # 3D translucent model (q = 3 … 9) + 3 orthogonal views
└── vk_ellipsoid_nd/       # General nD solver (n = 4 … 6, up to q = 27 variables)
```

## Key Features

* **Four Formulations per Dimension:**
  1. Axis-aligned, centered at origin ($q = n$)
  2. Arbitrary rotation, centered at origin ($q = \frac{n(n+1)}{2}$)
  3. Axis-aligned with shifted center ($q = 2n$)
  4. General ellipsoid with arbitrary rotation and center ($q = \frac{n(n+1)}{2} + n$)
* **Zero External Dependencies:** Pure modular JavaScript (ES6 Modules) and HTML5 Canvas — runs directly in any modern browser or via **GitHub Pages**.
* **Step-by-Step Inspection & Excel Export:** Full iteration history with visual playback and one-click `.csv` export formatted for Microsoft Excel.

## Quick Start

* **Online (GitHub Pages):** Enable GitHub Pages in repository settings (`Settings → Pages → Branch: main / root`) to launch the interactive suite directly in the browser.
* **Locally:** Open the repository folder in VS Code and launch `index.html` using the **Live Server** extension.

## References

1. *On the Construction of Ellipsoids of Extremal Volume* // Izvestiya AN SSSR. Ser. Tekhnicheskaya Kibernetika (Soviet Journal of Computer and Systems Sciences), 1987, No. 4, pp. 60–65. (In Russian).
2. Khort, V. N. *Extended Abstract of Candidate’s Dissertation in Physics and Mathematics (01.01.07 — Computational Mathematics)*. Moscow, 1988. (In Russian).

---