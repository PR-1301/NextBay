import icon from "../assets/nextbay-icon.png";
import logo from "../assets/nextbay-logo-web.png";

/** `full` shows the circular wordmark logo (large spots); the default is the compact NB icon. */
export function BrandLogo({ size = 40, full = false }) {
  return (
    <img
      src={full ? logo : icon}
      alt=""
      width={size}
      height={size}
      draggable={false}
      style={{
        display: "block",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: full ? "50%" : "26%",
        boxShadow: "0 0 0 1px rgba(11, 20, 40, 0.08), 0 6px 18px -8px rgba(11, 20, 40, 0.45)",
      }}
    />
  );
}
