import { useEffect } from "react";
import { setSmooth } from "./lib/scroll.js";
import { useRoute } from "./lib/route.jsx";
import Nav from "./sections/Nav.jsx";
import Hero from "./sections/Hero.jsx";
import Ticker from "./sections/Ticker.jsx";
import Featured from "./sections/Featured.jsx";
import How from "./sections/How.jsx";
import Ai from "./sections/Ai.jsx";
import Footer from "./sections/Footer.jsx";
import Toasts from "./components/Toast.jsx";
import { isWorkshop } from "./components/Page.jsx";
import Palette from "./components/Palette.jsx";
import Browse from "./pages/Browse.jsx";
import BlockPage from "./pages/BlockPage.jsx";
import Docs from "./pages/Docs.jsx";
import Tools from "./pages/Tools.jsx";
import Roadmap from "./pages/Roadmap.jsx";
import Changelog from "./pages/Changelog.jsx";
import Submit from "./pages/Submit.jsx";
import Saved from "./pages/Saved.jsx";
import Stacks from "./pages/Stacks.jsx";
import { docById, stackById } from "./lib/content.js";
import About from "./pages/About.jsx";
import Auth from "./pages/Auth.jsx";
import Account from "./pages/Account.jsx";
import NotFound from "./pages/NotFound.jsx";
import Unsubscribe from "./pages/Unsubscribe.jsx";
import Admin from "./pages/admin/Admin.jsx";
import Editor from "./pages/admin/Editor.jsx";
import Gate from "./pages/admin/Gate.jsx";
import { Activity, Profile, Team } from "./pages/admin/Team.jsx";
import Mail from "./pages/admin/Mail.jsx";
import Content from "./pages/admin/Content.jsx";
import Analytics from "./pages/admin/Analytics.jsx";
import Review from "./pages/admin/Review.jsx";
import { findBlock as blockById } from "./lib/store.js";

function Home() {
  return (
    <main>
      <Hero />
      <Ticker />
      <Featured />
      <How />
      <Ai />
      <Footer />
    </main>
  );
}

// /admin/... : never linked from the site, and every page sits behind the staff gate
function workshop(parts) {
  const [, sub, bid] = parts;
  const gated = (el, title, need) => [<Gate key={"gate-" + (sub || "")} need={need}>{el}</Gate>, title + " · Workshop"];
  switch (sub) {
    case "new":
      return gated(<Editor key="new" />, "New block");
    case "edit":
      return bid ? gated(<Editor key={bid} id={bid} />, "Edit block") : gated(<Admin />, "Blocks");
    case "inbox":
      return gated(<Admin tab="inbox" />, "Inbox");
    case "team":
      return gated(<Team />, "Team");
    case "activity":
      return gated(<Activity />, "Activity", "audit.view");
    case "content":
      return gated(<Content kind={bid} />, "Content", "content.edit");
    case "mail":
      return gated(<Mail />, "Mail", "mail.send");
    case "review":
      return gated(<Review />, "Review", "review.view");
    case "analytics":
      return gated(<Analytics />, "Analytics", "analytics.view");
    case "me":
      return gated(<Profile />, "Profile");
    default:
      return gated(<Admin />, "Blocks");
  }
}

// route -> [page element, browser tab title]
function resolve({ page, parts, query, n }) {
  const [, a] = parts;
  switch (page) {
    case "home":
      return [<Home />, null];
    case "browse":
      return [<Browse key={n} query={query} />, query.cat ? query.cat + " blocks" : "Browse blocks"];
    case "blocks":
      return a ? [<BlockPage key={a} id={a} query={query} />, blockById(a)?.title] : [<Browse key={n} query={query} />, "Browse blocks"];
    case "stacks":
      return [<Stacks key={a || "all"} id={a} />, a ? (stackById(a)?.title || "Stack") + " · Stacks" : "Stacks"];
    case "docs":
      return [<Docs section={a} />, (docById(a || "introduction")?.title || "Docs") + " · Docs"];
    case "tools":
      return [<Tools id={a} />, "Integrations"];
    case "roadmap":
      return [<Roadmap />, "Roadmap"];
    case "changelog":
      return [<Changelog />, "Changelog"];
    case "submit":
      return [<Submit key={n} query={query} />, "Submit a block"];
    case "saved":
      return [<Saved />, "Saved blocks"];
    case "about":
      return [<About />, "About"];
    case "login":
      return [<Auth key="login" mode="login" />, "Sign in"];
    case "signup":
      return [<Auth key="signup" mode="signup" />, "Create an account"];
    case "account":
      return [<Account />, "Account"];
    case "unsubscribe":
      return [<Unsubscribe query={query} />, "Unsubscribe"];
    case "aniket": // the old address, kept so bookmarks still work
      if (a !== "admin") return [<NotFound />, "Not found"];
      return workshop(parts.slice(1));
    case "admin":
      return workshop(parts);
    default:
      return [<NotFound />, "Not found"];
  }
}

export default function App() {
  const route = useRoute();
  // slow, smooth scrolling only on the landing page; native (fast) everywhere else
  useEffect(() => {
    setSmooth(route.page === "home");
  }, [route.page]);

  const [view, title] = resolve(route);
  // the workshop is a tool, not a page of the site: no public nav, no marketing footer
  const workshop = isWorkshop(route);
  useEffect(() => {
    document.documentElement.classList.toggle("is-workshop", workshop);
  }, [workshop]);

  useEffect(() => {
    document.title = title ? title + " · infra-blocks" : "infra-blocks · production-ready code blocks";
  }, [title]);

  return (
    <>
      {!workshop && <Nav page={route.page} />}
      {view}
      <Palette />
      <Toasts />
    </>
  );
}
