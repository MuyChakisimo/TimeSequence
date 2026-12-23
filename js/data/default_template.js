// The usual weekly program. Songs are "auto": they share the time left over.
const MIN = 60;

export const createMeetingTemplate = () => ({
  id: "meeting",
  name: "Reunión de entre semana",
  limitSec: 105 * MIN,
  gapSec: 1 * MIN,
  startTime: "",
  parts: [
    { title: "Canción y oración", auto: true },
    { title: "Palabras de introducción", seconds: 1 * MIN },
    { title: "1. Discurso", seconds: 10 * MIN, section: "tesoros" },
    { title: "2. Busquemos perlas escondidas", seconds: 10 * MIN, section: "tesoros" },
    { title: "3. Lectura de la Biblia", seconds: 4 * MIN, section: "tesoros" },
    { title: "4. Empecemos conversaciones", seconds: 3 * MIN, section: "maestros" },
    { title: "5. Hagamos revisitas", seconds: 4 * MIN, section: "maestros" },
    { title: "6. Hagamos discípulos", seconds: 5 * MIN, section: "maestros" },
    { title: "Canción", auto: true, section: "vida" },
    { title: "7. Nuestra vida cristiana", seconds: 15 * MIN, section: "vida" },
    { title: "8. Estudio bíblico de la congregación", seconds: 30 * MIN, section: "vida" },
    { title: "Palabras de conclusión", seconds: 3 * MIN },
    { title: "Canción y oración", auto: true },
  ],
});
