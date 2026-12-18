/**
 * plugins/vuetify.ts
 *
 * Framework documentation: https://vuetifyjs.com`
 */

// Styles
import "@mdi/font/css/materialdesignicons.css";
import "material-design-icons-iconfont/dist/material-design-icons.css";
import { md } from "vuetify/iconsets/md";
import { aliases as defaultAliases, mdi } from "vuetify/iconsets/mdi";
import "./vuetify.css";

// Composables
import { IconAliases, createVuetify } from "vuetify";

const aliases: IconAliases = {
  ...defaultAliases,
};

export default createVuetify(
  // https://vuetifyjs.com/en/introduction/why-vuetify/#feature-guides
  {
    icons: {
      defaultSet: "mdi",
      aliases,
      sets: {
        md,
        mdi,
      },
    },
    display: {
      mobileBreakpoint: "md",
      thresholds: {
        xs: 0,
        sm: 340,
        md: 540,
        lg: 800,
        xl: 1280,
      },
    },
    theme: {
      // Use a private id rather than the well-known
      // "vuetify-theme-stylesheet" default: anything injecting CSS into
      // the page (extensions, userscripts, other libraries) can target
      // the public id by name and overwrite the runtime CSS variables.
      stylesheetId: "mass-vuetify-theme",
      defaultTheme: "dark",
      themes: {
        light: {
          dark: false,
          colors: {
            fg: "#000000",
            background: "#f5f5f5",
            overlay: "#e7e7e7ff",
            panel: "#ffffff",
            default: "#ffffff",
            primary: "#03a9f4",
          },
        },
        dark: {
          dark: true,
          colors: {
            fg: "#f5f7fa",
            background: "#12141d",
            overlay: "#0c0e18",
            panel: "#141825",
            surface: "#141825",
            default: "#000000",
            primary: "#7ab8ff",
            error: "#ff5a6e",
            info: "#7ab8ff",
            success: "#4ad295",
            warning: "#ffb454",
          },
        },
      },
    },
  },
);
