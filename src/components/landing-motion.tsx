"use client";
// The landing page's motion: smooth scrolling, one hero entrance, and a few scroll reveals.
// Under prefers-reduced-motion all of it is skipped, smoothing included.
import { useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger, ScrollSmoother);

type Props = { header: ReactNode; children: ReactNode; className?: string };

export default function LandingMotion({ header, children, className }: Props) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const html = document.documentElement;
      const prevBehavior = html.style.scrollBehavior;
      html.style.scrollBehavior = "auto"; // ScrollSmoother does the easing; native smooth scroll would fight it.

      // Header gains a soft shadow once the page has moved. Created inside each branch below, after any smoother:
      // ScrollSmoother re-initialises every ScrollTrigger that already exists, and a trigger made out here would
      // fire its callback (the page loads scrolled when the URL has a #hash) inside the smoother's context, which
      // nests the outer context inside its own child and overflows the stack on the next revert.
      const headerEl = root.current?.querySelector<HTMLElement>("[data-header]");
      const headerShadow = () =>
        ScrollTrigger.create({
          start: 8,
          end: "max",
          onToggle: (self) => headerEl?.setAttribute("data-scrolled", String(self.isActive)),
        });

      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const smoother = ScrollSmoother.create({
          wrapper: "[data-smooth-wrapper]",
          content: "[data-smooth-content]",
          smooth: 1.1,
          smoothTouch: 0.1,
          effects: true,
        });
        headerShadow();

        // In-page links go through the smoother, landing just below the fixed header.
        const rootEl = root.current;
        const onClick = (e: MouseEvent) => {
          const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
          const id = a?.getAttribute("href");
          const target = id && id.length > 1 ? document.querySelector(id) : null;
          if (!target) return;
          e.preventDefault();
          smoother.scrollTo(target, true, "top 96px");
        };
        rootEl?.addEventListener("click", onClick);

        // Hero: photo settles, headline lines rise out of their masks, then copy, buttons and the strip.
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
        tl.set("[data-hero]", { autoAlpha: 1 })
          .from("[data-hero-photo]", { scale: 1.14, duration: 2.2, ease: "power2.out" }, 0)
          .from("[data-hero-line]", { yPercent: 110, duration: 1.1, stagger: 0.12 }, 0.15)
          .from("[data-hero-fade]", { y: 18, autoAlpha: 0, duration: 0.8, stagger: 0.1 }, 0.7)
          .from("[data-pillars] li", { y: 44, autoAlpha: 0, duration: 0.9, stagger: 0.08 }, 0.85);

        // Hero on scroll: the photo drifts slower than the page and the copy eases back.
        const heroScroll = { trigger: "[data-hero-section]", start: "top top", end: "bottom top", scrub: true };
        gsap.to("[data-hero-media]", { yPercent: 16, ease: "none", scrollTrigger: heroScroll });
        gsap.to("[data-hero-copy]", { y: -70, opacity: 0.2, ease: "none", scrollTrigger: { ...heroScroll } });

        // Section copy rises in once.
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
          gsap.from(el.children, {
            y: 34,
            autoAlpha: 0,
            duration: 0.9,
            stagger: 0.09,
            ease: "power3.out",
            scrollTrigger: { trigger: el, start: "top 82%", once: true },
          });
        });

        // Stats bento: tiles rise, then each picture draws itself: dots fill, rounds extend,
        // the meter runs up to the four-fifths line, and the audit chain links block by block.
        gsap
          .timeline({ scrollTrigger: { trigger: "[data-bento]", start: "top 80%", once: true } })
          .from("[data-bento] > li", { y: 40, autoAlpha: 0, duration: 0.8, stagger: 0.08, ease: "power3.out" })
          .from("[data-dots] i", { scale: 0, duration: 0.35, stagger: 0.008, ease: "back.out(2.4)" }, 0.3)
          .from("[data-rounds] i", { scaleX: 0, transformOrigin: "left", duration: 0.5, stagger: 0.22 }, 0.45)
          .from("[data-meter]", { scaleX: 0, transformOrigin: "left", duration: 1.2, ease: "power3.out" }, 0.55)
          .from("[data-chain] i", { autoAlpha: 0, x: -10, duration: 0.35, stagger: 0.12 }, 0.6);

        // Stats: count up once when the band scrolls into view.
        gsap.utils.toArray<HTMLElement>("[data-count]").forEach((el) => {
          const target = Number(el.dataset.count);
          const decimals = (el.dataset.count?.split(".")[1] ?? "").length;
          const suffix = el.dataset.suffix ?? "";
          const state = { v: 0 };
          el.textContent = `${(0).toFixed(decimals)}${suffix}`;
          gsap.to(state, {
            v: target,
            duration: 1.6,
            ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
            onUpdate: () => {
              el.textContent = `${state.v.toFixed(decimals)}${suffix}`;
            },
          });
        });

        // Photo grid: frames unveil upward, and each image drifts inside its frame while scrolling.
        gsap.from("[data-frame]", {
          clipPath: "inset(100% 0% 0% 0%)",
          duration: 1.2,
          stagger: 0.12,
          ease: "expo.out",
          scrollTrigger: { trigger: "[data-gallery]", start: "top 78%", once: true },
        });
        gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((img) => {
          gsap.fromTo(
            img,
            { yPercent: -7 },
            {
              yPercent: 7,
              ease: "none",
              scrollTrigger: { trigger: img.parentElement, start: "top bottom", end: "bottom top", scrub: true },
            },
          );
        });

        return () => {
          rootEl?.removeEventListener("click", onClick);
          smoother.kill();
        };
      });

      // Platform tour, wide screens only (added after the smoother, so its pin uses the smoother's transforms).
      // The stage of screens is pinned beside the four parts. A part takes over when it reaches the middle of the
      // viewport: its title darkens, its hairline fills as it scrolls through, and the stage cross-fades to its
      // screen. Narrow screens, reduced motion and no script keep the static rows, each with its own screen.
      mm.add("(prefers-reduced-motion: no-preference) and (min-width: 1000px)", () => {
        const tour = root.current?.querySelector<HTMLElement>("[data-tour]");
        const stage = tour?.querySelector<HTMLElement>("[data-tour-stage]");
        if (!tour || !stage) return;
        const steps = gsap.utils.toArray<HTMLElement>("[data-tour-step]", tour);
        const shots = gsap.utils.toArray<HTMLElement>("[data-tour-shot]", tour);
        const captions = gsap.utils.toArray<HTMLElement>("[data-tour-caption]", tour);
        if (!steps.length || steps.length !== shots.length) return;

        tour.setAttribute("data-live", "");
        steps[0].setAttribute("data-active", "");
        let current = 0;

        const show = (next: number) => {
          if (next === current) return;
          const dir = next > current ? 1 : -1;
          gsap.to(shots[current], { autoAlpha: 0, duration: 0.3, ease: "power2.in", overwrite: true });
          gsap.to(captions[current], { autoAlpha: 0, y: -8 * dir, duration: 0.25, ease: "power2.in", overwrite: true });
          gsap.fromTo(
            shots[next],
            { autoAlpha: 0, scale: 1.025 },
            { autoAlpha: 1, scale: 1, duration: 0.7, delay: 0.05, ease: "power3.out", overwrite: true },
          );
          gsap.fromTo(
            captions[next],
            { autoAlpha: 0, y: 10 * dir },
            { autoAlpha: 1, y: 0, duration: 0.5, delay: 0.15, ease: "power3.out", overwrite: true },
          );
          steps[current].removeAttribute("data-active");
          steps[next].setAttribute("data-active", "");
          current = next;
        };

        // Everything lines up on one line: the middle of the window below the fixed header. Each part's words are
        // centred there by the part's top padding (one header height); the stage is pinned centred on it.
        const headerH = root.current?.querySelector<HTMLElement>("[data-header]")?.offsetHeight ?? 76;
        const mid = () => headerH + (window.innerHeight - headerH) / 2;
        const pad = (el: HTMLElement) => parseFloat(getComputedStyle(el).paddingTop) || 0;
        const last = steps[steps.length - 1];
        // Before and after the pin the stage sits beside the first and the last part's words.
        const lead = () => Math.max(0, (steps[0].offsetHeight + pad(steps[0]) - stage.offsetHeight) / 2);
        const tail = () => Math.max(0, (last.offsetHeight - pad(last) - stage.offsetHeight) / 2);
        const centre = () => {
          stage.style.marginTop = `${lead()}px`;
        };
        centre();
        ScrollTrigger.addEventListener("refreshInit", centre);

        const top = () => Math.max(headerH + 16, mid() - stage.offsetHeight / 2);
        ScrollTrigger.create({
          trigger: stage,
          start: () => `top top+=${top()}`,
          endTrigger: tour,
          end: () => `bottom-=${tail()} top+=${top() + stage.offsetHeight}`,
          pin: stage,
          pinSpacing: false,
          invalidateOnRefresh: true,
        });

        steps.forEach((step, i) => {
          const range = { trigger: step, start: () => `top top+=${mid()}`, end: () => `bottom top+=${mid()}` };
          ScrollTrigger.create({
            ...range,
            onToggle: (self) => {
              if (self.isActive) show(i);
            },
          });
          const fill = step.querySelector("[data-tour-fill]");
          if (fill) {
            gsap.fromTo(fill, { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { ...range, scrub: true } });
          }
        });

        return () => {
          ScrollTrigger.removeEventListener("refreshInit", centre);
          stage.style.marginTop = "";
          tour.removeAttribute("data-live");
          steps.forEach((s) => s.removeAttribute("data-active"));
        };
      });

      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set("[data-hero]", { autoAlpha: 1 });
        headerShadow();
      });

      // Once the layout has settled (the tour switches layout above), re-measure every trigger, then honour a
      // #hash in the URL: the smoother resets the browser's own jump to it, so scroll there through the smoother.
      // This runs in a frame of its own, outside every GSAP context.
      const settle = requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        const id = decodeURIComponent(window.location.hash.slice(1));
        const target = id ? document.getElementById(id) : null;
        const smoother = ScrollSmoother.get();
        if (target && smoother) smoother.scrollTo(target, false, "top 96px");
      });

      return () => {
        cancelAnimationFrame(settle);
        html.style.scrollBehavior = prevBehavior;
      };
    },
    { scope: root },
  );

  return (
    <div ref={root} className={className}>
      {header}
      <div data-smooth-wrapper>
        <div data-smooth-content>{children}</div>
      </div>
    </div>
  );
}
