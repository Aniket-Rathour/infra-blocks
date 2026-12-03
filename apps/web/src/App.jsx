import { useEffect } from "react";
import { initScroll } from "./lib/scroll.js";
import { useRoute } from "./lib/route.js";
import Nav from "./sections/Nav.jsx";
import Hero from "./sections/Hero.jsx";
import Ticker from "./sections/Ticker.jsx";
import Featured from "./sections/Featured.jsx";
import How from "./sections/How.jsx";
import Ai from "./sections/Ai.jsx";
import Footer from "./sections/Footer.jsx";
import Browse from "./pages/Browse.jsx";

export default function App() {
  const route = useRoute();
  useEffect(() => {
    initScroll();
  }, []);

  return (
    <>
      <Nav page={route.page} />
      {route.page === "browse" ? (
        <Browse q={route.q} cat={route.cat} />
      ) : (
        <main>
          <Hero />
          <Ticker />
          <Featured />
          <How />
          <Ai />
          <Footer />
        </main>
      )}
    </>
  );
}
