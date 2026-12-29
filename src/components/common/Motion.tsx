import {
  cloneElement,
  isValidElement,
  Children,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { motion, useReducedMotion, useInView, animate } from "framer-motion";
import { X } from "lucide-react";
type Props = { children: ReactNode };
export function TextScramble({ children }: { children: string }) {
  const reduce = useReducedMotion(),
    [value, set] = useState(children);
  useEffect(() => {
    if (reduce) return;
    let n = 0;
    const t = setInterval(() => {
      n++;
      set(
        children.slice(0, n) +
          children
            .slice(n)
            .replace(/\w/g, () => String.fromCharCode(65 + Math.random() * 26)),
      );
      if (n >= children.length) clearInterval(t);
    }, 36);
    return () => clearInterval(t);
  }, [children, reduce]);
  return (
    <span className="scramble" aria-label={children}>
      <span aria-hidden>{value}</span>
      {children}
    </span>
  );
}
export function TextEffect({ children }: Props) {
  const reduce = useReducedMotion();
  return Children.map(
    typeof children === "string" ? children.split(/(?<=\s)/) : children,
    (c, i) => (
      <motion.span
        initial={reduce ? false : { opacity: 0, filter: "blur(6px)" }}
        animate={{ opacity: 1, filter: "blur(0px)" }}
        transition={{ delay: i * 0.09 }}
      >
        {c}
      </motion.span>
    ),
  );
}
export function AnimatedBackground({ id }: { id: string }) {
  return (
    <motion.i
      layoutId={id}
      className="activebg"
      transition={{ type: "spring", bounce: 0.18 }}
    />
  );
}
export function AnimatedNumber({
  value,
  format = String,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const [n, set] = useState(value),
    reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) {
      set(value);
      return;
    }
    const a = animate(n, value, {
      duration: 0.32,
      onUpdate: (v) => set(Math.round(v)),
      onComplete: () => set(value),
    });
    return () => a.stop();
  }, [value, reduce]);
  return (
    <span style={{ fontVariantNumeric: "tabular-nums" }}>
      {format(reduce ? value : n)}
    </span>
  );
}
export function InfiniteSlider({ children }: Props) {
  const ref = useRef<HTMLDivElement>(null),
    visible = useInView(ref),
    reduce = useReducedMotion();
  return (
    <div className="slider" ref={ref}>
      <div
        className="track"
        style={{ animationPlayState: visible ? "running" : "paused" }}
        onMouseEnter={(e) =>
          e.currentTarget.getAnimations()[0]?.updatePlaybackRate(0.2)
        }
        onMouseLeave={(e) =>
          e.currentTarget.getAnimations()[0]?.updatePlaybackRate(1)
        }
      >
        <div>{children}</div>
        {!reduce && (
          <div aria-hidden>
            {Children.map(children, (child) =>
              isValidElement<{ tabIndex?: number }>(child)
                ? cloneElement(child, { tabIndex: -1 })
                : child,
            )}
          </div>
        )}
      </div>
    </div>
  );
}
export function Spotlight({ children }: Props) {
  return (
    <div
      className="spot"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          "--at",
          e.clientX - r.x + "px " + (e.clientY - r.y) + "px",
        );
      }}
    >
      {children}
    </div>
  );
}
export function MorphingDialog({
  children,
  close,
  title,
}: Props & { close: () => void; title: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <motion.div
        className="p-6 space-y-4"
        initial={{ scale: 0.88, opacity: 0, borderRadius: 80 }}
        animate={{ scale: 1, opacity: 1, borderRadius: 22 }}
      >
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  );
}
export function MorphingPopover({ children }: Props) {
  return (
    <motion.div
      className="popover"
      initial={{ scale: 0.94, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
    >
      {children}
    </motion.div>
  );
}
export function AnimatedGroup({ children }: Props) {
  const reduced = useReducedMotion();
  return (
    <div className="gridcards">
      {Children.map(children, (c, index) => (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, margin: "90px 0px" }}
          transition={{
            duration: reduced ? 0 : 0.38,
            delay: reduced ? 0 : (index % 4) * 0.045,
            ease: [0.2, 0.75, 0.25, 1],
          }}
        >
          {c}
        </motion.div>
      ))}
    </div>
  );
}
