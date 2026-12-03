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
import Palette from "./components/Palette.jsx";
import Browse from "./pages/Browse.jsx";
import BlockPage from "./pages/BlockPage.jsx";
import Docs from "./pages/Docs.jsx";
import Tools from "./pages/Tools.jsx";
import Roadmap from "./pages/Roadmap.jsx";
import Changelog from "./pages/Changelog.jsx";
import Submit from "./pages/Submit.jsx";
import Saved from "./pages/Saved.jsx";
import About from "./pages/About.jsx";
import Auth from "./pages/Auth.jsx";
import Account from "./pages/Account.jsx";
import NotFound from "./pages/NotFound.jsx";
import Admin from "./pages/admin/Admin.jsx";
import Editor from "./pages/admin/Editor.jsx";
import { findBlock as blockById } from "./lib/store.js";
import { docById } from "./data/docs.jsx";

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
    case "docs":
      return [<Docs section={a} />, (docById(a || "introduction")?.title || "Docs") + " · Docs"];
    case "tools":
      return [<Tools id={a} />, "For AI"];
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
    case "aniket": {
      // the workshop: reachable only by typing /aniket/admin
      if (a !== "admin") return [<NotFound />, "Not found"];
      const [, , sub, bid] = parts;
      if (sub === "new") return [<Editor key="new" />, "New block"];
      if (sub === "edit" && bid) return [<Editor key={bid} id={bid} />, "Edit block"];
      return [<Admin />, "Workshop"];
    }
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

  useEffect(() => {
    document.title = title ? title + " · infra-blocks" : "infra-blocks · production-ready code blocks";
  }, [title]);

  return (
    <>
      <Nav page={route.page} />
      {view}
      <Palette />
      <Toasts />
    </>
  );
}
