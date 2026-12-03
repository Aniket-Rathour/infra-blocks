import { useEffect } from "react";
import { initScroll } from "./lib/scroll.js";
import Hero from "./sections/Hero.jsx";
import Manifesto from "./sections/Manifesto.jsx";
import Blocks from "./sections/Blocks.jsx";
import Split from "./sections/Split.jsx";
import Ai from "./sections/Ai.jsx";
import Footer from "./sections/Footer.jsx";

export default function App() {
  useEffect(() => {
    initScroll();
  }, []);

  return (
    <main>
      <Hero />
      <Manifesto />
      <Blocks />
      <Split />
      <Ai />
      <Footer />
    </main>
  );
}
