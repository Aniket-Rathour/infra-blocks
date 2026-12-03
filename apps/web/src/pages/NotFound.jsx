import Page from "../components/Page.jsx";
import { openPalette } from "../components/Palette.jsx";
import { goBrowse, goHome } from "../lib/route.jsx";
import "./pages.css";
import Plate from "../components/Plate.jsx";

export default function NotFound({ what = "page" }) {
  return (
    <Page className="nf" cta={false}>
      <div className="nf-inner">
        <p className="nf-big" aria-hidden="true">
          404
        </p>
        <p className="eyebrow">Missing {what}</p>
        <h1>
          This {what} is not <i>built yet.</i>
        </h1>
        <p className="page-lede">The link may be old, or the {what} may have moved. Here is how to get back on track.</p>
        <div className="nf-acts">
          <button className="btn btn-ink" onClick={() => goHome()}>
            Go home
          </button>
          <button className="btn btn-line" onClick={() => goBrowse()}>
            Browse blocks ↗
          </button>
          <button className="btn btn-line" onClick={openPalette}>
            Search
          </button>
        </div>
        <div className="nf-plate">
          <Plate name="fog" />
        </div>
      </div>
    </Page>
  );
}
