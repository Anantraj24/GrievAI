/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        subtle: "var(--bg-subtle)",
        ink: "var(--text-primary)",
        muted: "var(--text-muted)",
        line: "var(--border-default)",
        "line-strong": "var(--border-strong)",
        student: {
          DEFAULT: "var(--accent-student)",
          hover: "var(--accent-student-hover)",
          tint: "var(--accent-student-tint)",
        },
        authority: {
          DEFAULT: "var(--accent-authority)",
          hover: "var(--accent-authority-hover)",
          tint: "var(--accent-authority-tint)",
        },
        admin: {
          DEFAULT: "var(--accent-admin)",
          hover: "var(--accent-admin-hover)",
          tint: "var(--accent-admin-tint)",
        },
        status: {
          success: "#166534",
          "success-bg": "#ECFDF3",
          "success-border": "#BBF7D0",
          warning: "#92400E",
          "warning-bg": "#FFFBEB",
          "warning-border": "#FDE68A",
          danger: "#991B1B",
          "danger-bg": "#FEF2F2",
          "danger-border": "#FECACA",
          info: "#1E40AF",
          "info-bg": "#EFF6FF",
          "info-border": "#BFDBFE",
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        tag: "4px",
        control: "6px",
        panel: "8px",
      },
      boxShadow: {
        overlay: "0 10px 25px -5px rgba(19, 27, 41, 0.12), 0 4px 10px -4px rgba(19, 27, 41, 0.06)",
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/container-queries'),
  ],
};
