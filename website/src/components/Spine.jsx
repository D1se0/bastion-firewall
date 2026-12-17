import { motion, useScroll, useSpring, useTransform } from 'motion/react';

/* El conducto de la página: una vena vertical con un paquete que baja según el scroll. */
export default function Spine() {
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, { stiffness: 140, damping: 26, mass: .4 });
  const top = useTransform(smooth, v => `${v * 100}%`);
  const height = useTransform(smooth, v => `${v * 100}%`);
  return (
    <div className="spine" aria-hidden="true">
      <div className="spine-rail" />
      <motion.div className="spine-fill" style={{ height }} />
      <motion.div className="spine-packet" style={{ top }} />
    </div>
  );
}
