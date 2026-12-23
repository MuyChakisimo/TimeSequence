// All saved data goes through here, under one prefix.
const PREFIX = "timesequence.v2.";

export const storage = {
  load(key, fallback = null) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },

  save(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (error) {
      console.error("Could not save", key, error);
    }
  },
};
