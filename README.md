# PackCraft Studio: packaging spec, dieline and sign-off in one screen

**Live app:** https://juliiyabrodska-tech.github.io/packaging-studio-app-/

Packaging projects stall between marketing, the print house and production: specs live in email
threads, dielines get redrawn by hand, and nobody is sure which version was approved. This app
holds the whole specification in one place and produces the files each side needs.

It was built to a specification I set myself, as a working answer to the question "can a
configurator like this exist in the browser". A real project starts from the client's own
structures, board library and approval rules, so treat the structure list and the cost model
below as the shape of the tool, not as its final scope.

## Screenshot

![PackCraft Studio — 2D dieline view with structure, materials and variant panels](screenshots/app-overview.png)

## What it does

Seven steps, left to right: Project · Structure · Materials · Artwork · Variants · Preview · Sign-off.

- **Configure the pack.** Three structures — closed show-box carton, basket carrier with an open
  handle, tension sleeve wrap — plus board grade, print method, coating and options such as cell
  dividers, finger cutouts, a moisture barrier or a tear perforation strip.
- **Set the assortment.** Grids from 1×2 to 3×3 units. Carton length, width and height are
  calculated from unit diameter, grid and tolerance; manual override unlocks L/W/H for a
  dimension the client dictates.
- **See it as you type.** A parametric 2D dieline with cut, crease, bleed and safe-zone layers,
  and a 3D view of the assembled pack carrying the uploaded artwork.
- **Catch the folding problems.** Clearance, glue flap, caliper and panel-width rules run on every
  change and separate critical errors from advisory notes. While a critical error stands, every
  export is locked — a dieline with an invalid dimension never leaves the app.
- **Get the numbers.** Board blank area, empty and filled weight, per-unit and per-batch cost,
  make-ready waste, freight and target margin, in USD, EUR, GBP or UAH.
- **Record the sign-off.** Three local review entries (BOM, finance, marketing) gate the PDF.
  These are notes saved in the browser for workflow tracking — no identity verification, and no
  legal or contractual force.
- **Hand it over.** 2-page PDF spec sheet, SVG dieline, DXF for CAD, bill of materials as CSV,
  PNG and JPG previews, project JSON, or one ZIP holding all of it.

Cost figures come from an area × grammage × price model and are meant for early quoting, not as a
supplier price. Currency conversion uses static rates entered by hand, shown with their date.

## Stack

React 19, TypeScript, Vite 6, Tailwind CSS 4, jsPDF, JSZip. Runs entirely in the browser; the
project is saved to local storage and travels as JSON. No server, no account, no upload.

## Run locally

Prerequisite: Node.js

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint    # tsc --noEmit
npm run build
```

Built by Yuliia Brodska with AI-assisted development (Google AI Studio, Claude).
