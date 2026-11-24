import camera from './images/camera.jpg';
import gaming from './images/gaming.jpg';
import circuits from './images/circuits.jpg';
import keyboard from './images/keyboard.jpg';
import studio from './images/studio.jpg';
import code from './images/code.jpg';

export const stories = [
  { slug: 'second-life', category: 'Technology', title: 'The second life of a digital camera.', summary: 'A weekend with an older mirrorless camera makes a surprisingly good case for keeping the gear you already own.', author: 'Mira Chen', date: '2026-11-20', image: camera, alt: 'Black mirrorless camera with a mounted lens on a pale background',
    intro: 'The first photograph I took was of the battery charger. I had spent so long looking for it that the little green light felt worth recording. By the time I carried the camera outside, I had already remembered something my phone had taught me to forget: a photograph can take a little preparation.',
    heading: 'Working within the frame', body: 'I left the zoom at one focal length and walked the same block twice. On the first pass I noticed shop signs. On the second I noticed their reflections. The sensor had acquired no new abilities between the two walks. I had just given myself a smaller question to answer.',
    close: 'Before trading in a camera, I would spend one afternoon with a charged battery and an empty card. The useful test is whether it still makes the pictures you want to bring home.' },
  { slug: 'spectator-screen', category: 'Gaming', title: 'Beyond the spectator screen.', summary: 'From the floor of a competitive gaming hall, the most revealing moments happen between rounds.', author: 'Eli Navarro', date: '2026-11-19', image: gaming, alt: 'Competitors wearing headsets at illuminated monitors in a gaming venue',
    intro: 'From the aisle, the match looks quiet. Five players sit almost motionless under their headsets. On the spectator screen, an entire team has changed direction. You can see the decision. What you miss is the half-second of conversation that made it possible.',
    heading: 'Reading the room', body: 'Between rounds, one player lifted a hand off the keyboard to trace a route through the air. A teammate nodded before the line was finished. The next round looked effortless from the overhead camera. At floor level, it looked rehearsed.',
    close: 'On the way out I stopped watching the scoreboard. I watched the losing side pull their chairs together. For the first time that evening, the next game already seemed to have started.' },
  { slug: 'room-to-think', category: 'Culture', title: 'A desk with room to think.', summary: 'On the small pleasure of leaving part of a workspace deliberately empty.', author: 'Ada Ellis', date: '2026-11-18', image: studio, alt: 'An open wooden work table beside a sunlit window and tall plants',
    intro: 'The best change I made to my desk this year was moving the spare monitor into the cupboard. In the space it left, a notebook could stay open. Then a second book fit beside it. My attention had somewhere other than a tab to go.',
    heading: 'What earns its place', body: 'For a week I left the right-hand corner empty. A sketch of a page layout spent an afternoon there. The next morning it held the screws from a broken mouse. The space was useful precisely because it did not have a permanent job.',
    close: 'The spare screen still comes out for long editing sessions. I like it better that way. I get to choose what the desk is for each morning.' },
  { slug: 'local-model', category: 'AI', title: 'What it takes to run a model locally', summary: 'Memory, latency and the practical limits of a personal machine.', author: 'Mira Chen', date: '2026-11-17', image: circuits, alt: 'Close detail of chips and components on a circuit board',
    intro: 'The first useful measurement came before the first answer. How long did it take to load the model into memory? On a laptop shared with a browser and an editor, that wait is part of the experience.',
    heading: 'Measure the pause', body: 'Start with a prompt you actually use. Record the time until the first token, then the time until the full answer. Repeat with the same model already loaded. Cold and warm runs answer different questions.',
    close: 'I kept the smaller model on the machine. It finished the everyday prompts while the question was still fresh in my mind.' },
  { slug: 'abort-fetch', category: 'Development', title: 'Cancel the fetch that no longer matters', summary: 'A small JavaScript pattern for handling requests as a reader moves between pages.', author: 'Sam Patel', date: '2026-11-16', image: code, alt: 'Source code open on a laptop screen',
    intro: 'A reader opens a story, changes their mind and clicks another. The first request is still travelling. If it arrives last, a perfectly successful response can put the wrong article on screen.',
    heading: 'Give the request a lifetime', body: 'Create the controller when the component starts the request. Return a cleanup function from the effect so navigation can cancel work that belongs to the previous screen.',
    code: 'useEffect(() => {\n  const controller = new AbortController();\n  loadArticle(slug, controller.signal);\n  return () => controller.abort();\n}, [slug]);', close: 'Inside loadArticle, pass the signal to fetch. Handle an intentional abort quietly and surface other failures to the reader.' },
  { slug: 'keyboard', category: 'Technology', title: 'The case for a quieter keyboard', summary: 'How an ordinary low-profile keyboard changed the sound of a shared room.', author: 'Ada Ellis', date: '2026-11-14', image: keyboard, alt: 'White low-profile keyboard on a wooden desk',
    intro: 'I knew exactly when the person at the next desk started writing. The sound of a keyboard travels farther than its owner expects. Trying a quieter board made the whole room feel a little less hurried.',
    heading: 'Listen before you buy', body: 'The return stroke was louder than the initial press. A desk mat softened the resonance from the tabletop, but it did little for the sharp sound of the space bar. Testing a full sentence told me more than tapping one switch.',
    close: 'My favourite board turned out to be the one I could forget about halfway through a paragraph.' }
];
export const directions = {
  editorial: { name: 'Modern Editorial', lead: 'second-life', section: 'The latest' },
  magazine: { name: 'Dark Tech Magazine', lead: 'spectator-screen', section: 'Latest dispatches' },
  independent: { name: 'Minimal Independent', lead: 'room-to-think', section: 'Recent writing' }
};
