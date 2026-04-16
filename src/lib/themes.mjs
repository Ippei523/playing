export const THEMES = {
  default: {
    name: "default",
    title: "Token Face",
    styles: ["neutral", "sweat", "blink", "shock"]
  },
  wa: {
    name: "wa",
    title: "Kao Banashi",
    styles: ["neutral", "sweat", "pale", "anger"]
  },
  office: {
    name: "office",
    title: "Salary Face",
    styles: ["neutral", "blink", "sweat", "pale"]
  },
  shojo: {
    name: "shojo",
    title: "Mood Girl",
    styles: ["neutral", "blink", "shock", "sparkle"]
  },
  robot: {
    name: "robot",
    title: "Unit Face",
    styles: ["neutral", "scan", "glitch", "alarm"]
  }
};

const FACE_LIBRARY = {
  calm: {
    neutral: "( ^_^ )",
    blink: "( -_^ )",
    sparkle: "( *^_^* )",
    scan: "[ ^_^ ]"
  },
  focused: {
    neutral: "( -_- )",
    blink: "( -.- )",
    sweat: "( -_-; )",
    scan: "[ -_- ]"
  },
  strained: {
    neutral: "( ._. )",
    sweat: "( ._.; )",
    pale: "( ;_; )",
    anger: "( >_< )",
    shock: "( o_o; )",
    glitch: "[ ._. ]"
  },
  broke: {
    neutral: "( x_x )",
    pale: "( @.@ )",
    alarm: "( !x! )",
    shock: "( ;o; )",
    anger: "( >_<# )",
    glitch: "[ x_x ]"
  }
};

export function resolveTheme(themeName = "default") {
  return THEMES[themeName] || THEMES.default;
}

export function decorateStatus(status, themeName = "default", seed = "") {
  const theme = resolveTheme(themeName);
  const styles = theme.styles;
  const index = Math.abs(hashString(`${theme.name}:${status.mood}:${seed}`)) % styles.length;
  const style = styles[index];
  const face = FACE_LIBRARY[status.mood]?.[style] || FACE_LIBRARY[status.mood]?.neutral || status.face;

  return {
    ...status,
    face,
    style,
    themeTitle: theme.title
  };
}

function hashString(value) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash) + value.charCodeAt(index);
    hash |= 0;
  }
  return hash;
}
