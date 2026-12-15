import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      borderColor: {
        subtle: "var(--border-subtle)",
        default: "var(--border-default)",
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        canvas: "var(--surface-canvas)",
        surface: {
          DEFAULT: "var(--surface)",
          subtle: "var(--surface-subtle)",
          hover: "var(--surface-hover)",
          inverse: "var(--surface-inverse)",
        },
        "text-inverse": "var(--text-inverse)",
        topbar: "var(--topbar-bg)",
        accent: {
          DEFAULT: "var(--accent)",
          soft: "var(--accent-soft)",
          ink: "var(--accent-ink)",
        },
        ink: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
        danger: "var(--danger)",
        warning: "var(--warning)",
        success: "var(--success)",
        interactive: {
          DEFAULT: "var(--interactive)",
          ring: "var(--interactive-ring)",
          soft: "var(--interactive-soft)",
        },
        link: "var(--link)",
      },
    },
  },
  plugins: [],
};
export default config;
