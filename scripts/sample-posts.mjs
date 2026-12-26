// Placeholder posts for judging the design. They are written to the database in
// MONGO_URL under the owner's account and carry the "sample" tag.
//   node scripts/sample-posts.mjs add
//   node scripts/sample-posts.mjs remove
import 'dotenv/config';
import mongoose from 'mongoose';
import Post from '../backend/models/postModel.js';
import User from '../backend/models/userModel.js';
import Comment from '../backend/models/commentModel.js';
import { Progress } from '../backend/controllers/progress.js';
import { Notice } from '../backend/controllers/notifications.js';
import { createpost } from '../backend/controllers/postController.js';
import { loadSite, ownerEmail } from '../backend/utils/site.js';

const photos = {
  castle:'1518709268805-4e9042af9f23', horse:'1553284965-83fd3e82fa5a', forest:'1448375240586-882707db888b', valley:'1511884642898-4c92249e20b6',
  hills:'1470071459604-3b5ec3a7fe05', alley:'1533050487297-09b450131914', crossing:'1540959733332-eab4deabeeaf', cars:'1542051841857-5f90071e7989',
  neon:'1503899036084-c55cdd92da26', ramen:'1557872943-16a5ac26437e', bowl:'1569718212165-3a8278d5f624', bread:'1509440159596-0249088772ff',
  beans:'1447933601403-0c6688de566e', cups:'1495474472287-4d71bcdd2085', kyoto:'1493976040374-85c8e12f0c0e', fuji:'1528164344705-47542687000d',
  maples:'1545569341-9eb8b30979d9', aurora:'1531366936337-7c912a4589a7', keys:'1587829741301-dc798b83add3', gpu:'1591488320449-011701bb6704', desk:'1593640408182-31c70c8268f5',
  retro:'1550745165-9bc0b252726f', peaks:'1506905925346-21bda4d32df4', path:'1441974231531-c6227db76b6e',
};
// The main colour of each cover, as the editor would find it.
const colors = { castle:'#ba845e', alley:'#36e2d5', path:'#baaa5e', neon:'#4597d3', horse:'#5e9bba', ramen:'#e29436', beans:'#d56b44', bread:'#ba855e', kyoto:'#d36d45', aurora:'#4e88ca', cars:'#36bce2', hills:'#bab05e', forest:'#ba5ea5', desk:'#4e9dca' };
const photo = name => 'https://images.unsplash.com/photo-' + photos[name] + '?auto=format&fit=crop&w=1600&q=80';
const picture = (name, alt) => '<img src="' + photo(name) + '" alt="' + alt + '">';
const gallery = (...items) => '<p class="box-gallery">' + items.map(item => picture(...item)).join('') + '</p>';
const p = (...lines) => lines.map(line => '<p>' + line + '</p>').join('');
const h = text => '<h2>' + text + '</h2>';
const video = link => '<p><a href="' + link + '">' + link + '</a></p>';
const entry = (name, image, alt, ...lines) => h(name) + (image ? '<p>' + picture(image, alt) + '</p>' : '') + p(...lines);
const spoiler = (title, text) => '<p class="box-spoiler">' + title + ':</p><p class="box-spoiler">' + text + '</p>';
const checks = items => '<ul>' + items.map(([name, hint]) => '<li data-list="unchecked"><strong>' + name + '</strong> ' + hint + '</li>').join('') + '</ul>';
const table = rows => '<table><tbody>' + rows.map(row => '<tr>' + row.map(cell => '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
const steps = items => '<ol>' + items.map(item => '<li>' + item + '</li>').join('') + '</ol>';
const label = '<p class="box-note">Sample post for testing the design. Replace or remove it before launch.</p>';
const copy = 'None. This is placeholder text, not a real test';

const posts = [
  { slug:'sample-witcher-3-review', title:'The Witcher 3 still makes other open worlds look empty', format:'review', category:'gaming', subject:'The Witcher 3: Wild Hunt',
    tags:['rpg','open world'], image:'castle', alt:'A castle standing in morning fog', featured:true,
    description:'A monster hunter looks for his adopted daughter, and nearly every village on the way has a story worth stopping for.',
    review:{ kind:'game', score:9.5, verdict:'Essential', parts:[{name:'Story',score:10},{name:'World',score:9.5},{name:'Music',score:9.5},{name:'Combat',score:8}],
      good:['Side quests with real consequences','A world that feels lived in','Two excellent expansions'], bad:['Combat takes a while to open up','Menus get crowded late on'], platforms:'PC, PlayStation, Xbox, Switch', testedOn:'PC', copy },
    content:p('You arrive in Velen looking for a missing woman. An hour later you are standing in a swamp, holding a doll, wondering whether you just did something terrible. That is The Witcher 3 at its best.',
      'Geralt is a working man. He takes contracts, argues about the fee and tries not to get involved. The game is about how badly that last part goes.') + h('Small stories, told properly') +
      p('A contract that starts as a simple monster hunt will often end with a family secret. You study tracks, talk to the neighbours, and slowly understand what happened before you draw a sword.', 'The best choices do not say which answer is right. You find out hours later, usually when it is too late to go back.') +
      gallery(['forest','Light falling through a dark forest'],['valley','A river running through a misty valley'],['horse','A white horse galloping past trees']) +
      h('The world does the talking') + p('Each region has its own weather, music and mood. White Orchard is gentle. Velen is mud and hunger. Skellige is wind, cliffs and long boat rides.') +
      video('https://www.youtube.com/watch?v=c0i88t0Kacs') + h('Where it shows its age') + p('Fights are more about preparation than reflexes. If you skip oils, signs and potions, most of them blur together. Give the alchemy menu ten minutes and the combat improves a lot.') +
      spoiler('About the Baron','How his story ends depends on a choice you make somewhere else entirely, before you know the two are connected.') + p('Few games this long respect your time this well. Start it when you have a free month.') },
  { slug:'sample-cyberpunk-2077-review', title:'Cyberpunk 2077 finally became the game on the poster', format:'review', category:'gaming', subject:'Cyberpunk 2077',
    tags:['rpg','first person'], image:'alley', alt:'A narrow alley lit by neon signs',
    description:'After a rough launch and years of updates, Night City is now one of the best places to get lost in.',
    review:{ kind:'game', score:8.5, verdict:'Worth coming back for', parts:[{name:'City',score:9.5},{name:'Characters',score:9},{name:'Combat',score:8.5},{name:'Open world systems',score:7}],
      good:['Night City itself','Builds that play very differently','Companions you care about'], bad:['Crowds rarely react to you','Needs strong hardware to shine'], platforms:'PC, PlayStation 5, Xbox Series X and S', testedOn:'PC', copy },
    content:p('Some games are remembered for their launch. Cyberpunk 2077 had one of the hardest in recent years, and has spent the time since then quietly fixing it.', 'Update 2.0 rebuilt the skill trees, the police and the way cyberware works. The result feels less like a patch and more like a second attempt.') +
      h('A city built for walking') + p('Leave the car. Markets open into courtyards, courtyards open into stairwells, and somebody is always arguing two floors up. Few game cities reward wandering this much.') +
      gallery(['crossing','People crossing a street under bright screens'],['cars','Cars waiting at a junction at night'],['neon','Tall signs glowing above a busy street']) +
      h('Pick a way to play and commit') + p('You can sneak through a building without touching anyone, shut it down from across the road, or dash through it with a blade. The new perks make each of those feel like its own game.') +
      video('https://www.youtube.com/watch?v=8X2kIfS6fb8') + h('What is still missing') + p('The city looks alive but does not always behave that way. Most people on the street are scenery, and random events repeat sooner than you would like.') +
      spoiler('About the ending','There are several, and the kindest one is not the one most people pick first.') + p('If you bounced off it at launch, this is the version to try.') },
  { slug:'sample-white-orchard-checklist', title:'White Orchard checklist: what to do before you leave', format:'guide', category:'gaming', subject:'The Witcher 3: Wild Hunt', checked:'placeholder text, not checked',
    tags:['rpg','walkthrough'], image:'path', alt:'A sunlit path through tall trees', description:'The opening area teaches you the whole game. Tick these off before you ride to Vizima.',
    content:p('White Orchard is small, safe and easy to rush. These stops give you gear, coin and habits that help for the next fifty hours.') + h('Quests') +
      checks([['Devil by the Well','Your first proper contract. Bring oil and read the notes.'],['Twisted Firestarter','Find out who burned the smithy, then decide what to say.'],['A Frying Pan, Spick and Span','Short, and funnier than it sounds.'],['Missing in Action','A search across the old battlefield.']]) +
      h('Around the map') + checks([['Places of power','Each one gives an ability point the first time you use it.'],['Notice boards','Reading one adds nearby places to your map.'],['Tomira the herbalist','Buy recipes and ask about local plants.'],['The inn','Learn Gwent here and win your first cards.']]) +
      h('Before the griffin') + p('Craft Thunderbolt and at least one bomb. Fight it in the open, and use Aard when it hovers.') + gallery(['hills','Clouds over green hills'],['horse','A white horse galloping past trees']) +
      h('Good habits to start now') + checks([['Pick every herb','You need far more than you think.'],['Repair often','Worn swords do less damage.'],['Save before talking','Some conversations close quests.']]) },
  { slug:'sample-night-city-first-hours', title:'Night City: ten things to do in your first evening', format:'guide', category:'gaming', subject:'Cyberpunk 2077', checked:'placeholder text, not checked',
    tags:['beginner','walkthrough'], image:'neon', alt:'Tall signs glowing above a busy street', description:'A calm route through the opening hours, so the city does not swallow you whole.',
    content:p('The game throws calls, messages and map icons at you from the start. Ignore most of them. This order works well.') + h('Get set up') +
      checks([['Visit Viktor','The first ripperdoc you meet sorts out your basic cyberware.'],['Pick two attributes','Spreading points thin makes the middle of the game slow.'],['Turn on subtitles','Important lines arrive while people are shouting.'],['Try the photo mode','You will want it sooner than you think.']]) +
      h('Earn some money') + checks([['Police scanner jobs','Quick fights with good loot.'],['Gigs in Watson','Short jobs that teach stealth.'],['Sell the junk','Keep crafting parts, sell the rest.']]) + picture('cars','Cars waiting at a junction at night').replace(/^/,'<p>') + '</p>' +
      h('Slow down') + checks([['Walk through Kabuki','The market is the best introduction to the city.'],['Answer the taxi','A strange car will call you. Say yes.'],['Finish a side story','They are often better than the main one.']]) },
  { slug:'sample-gwent-essay', title:'I was meant to save the world, but there was a card game', format:'essay', category:'gaming', subject:'The Witcher 3: Wild Hunt',
    tags:['opinion'], image:'horse', alt:'A white horse galloping past trees', description:'On side activities, and why the best ones make you forget what you came for.',
    content:p('There is a war on. My daughter is missing. The sky is doing something it should not. And I am asking a blacksmith whether he fancies a quick round.','Every big game has a side activity. Most are there to fill a map. Gwent is there because somebody clearly loved it.') +
      h('Permission to waste time') + p('Long stories need rest. A card table is a place where nothing is at stake, and that makes the serious parts feel heavier when you return to them.') +
      '<blockquote>The best distractions do not pull you out of a world. They give you a reason to stay in it.</blockquote>' + p('I finished the story eventually. I still remember the cards first.') },
  { slug:'sample-miso-ramen', title:'Miso ramen on a weeknight, without the twelve-hour broth', format:'guide', category:'food', checked:'placeholder text, not checked',
    tags:['cooking','noodles'], image:'ramen', alt:'A bowl of ramen with soft eggs', description:'A rich bowl in about forty minutes, using one pot and things you can find in most shops.',
    content:p('Real ramen shops simmer bones for most of a day. At home you can get surprisingly close by building flavour in the paste instead.') + h('Shopping list') +
      checks([['Miso paste','Red for depth, white for sweetness. Mix both if you can.'],['Stock','One litre, chicken or vegetable.'],['Fresh noodles','Thin and springy.'],['Eggs','One for each person.'],['Garlic and ginger','More than feels sensible.'],['Spring onions','For the top.']]) + h('Method') +
      steps(['Boil the eggs for six and a half minutes, then cool them in cold water.','Fry the garlic and ginger gently until they smell sweet.','Stir in the miso and let it catch slightly on the pan.','Add the stock and simmer for ten minutes. Do not boil it hard.','Cook the noodles separately and drain them well.','Put everything together and eat it straight away.']) +
      gallery(['bowl','A bowl of noodles with prawns and eggs'],['ramen','A bowl of ramen with soft eggs']) + h('If something goes wrong') + table([['Problem','Likely cause','Fix'],['Too salty','Miso added at the end','Add stock, not water'],['Thin taste','Paste was not fried','Fry it for a minute longer'],['Soft noodles','Left in the soup','Serve at once']]) },
  { slug:'sample-pour-over-dripper-review', title:'A plain ceramic dripper is all the coffee gear most people need', format:'review', category:'food', subject:'Ceramic pour-over dripper',
    tags:['coffee','kitchen'], image:'beans', alt:'Roasted coffee beans', description:'No screen, no app and nothing to break except the dripper itself.',
    review:{ kind:'product', score:8, verdict:'Simple and lasting', parts:[{name:'Taste',score:9},{name:'Ease of use',score:7.5},{name:'Value',score:9}], good:['Clean, bright coffee','Cheap to own for years'], bad:['Takes practice','Makes one or two cups at a time'], testedOn:'A home kitchen', copy },
    content:p('Coffee gear has a way of multiplying. A ceramic cone and a paper filter is the point where most people could happily stop.') + h('What it does well') + p('You control the water, the time and the grind. When a cup is good, you know why. When it is bad, you know that too.') +
      gallery(['cups','Three people holding cups of coffee'],['beans','Roasted coffee beans']) + h('What takes practice') + p('Pouring slowly is harder than it looks before you have had any coffee. Expect a week of uneven cups.') },
  { slug:'sample-first-sourdough', title:'Your first sourdough loaf, one calm step at a time', format:'tutorial', category:'food', tags:['baking','bread'], image:'bread', alt:'Rustic loaves with ears of wheat',
    description:'Four ingredients, two days and very little actual work.',
    content:p('Sourdough sounds difficult because people talk about it like chemistry. Most of the job is waiting.') + h('What you need') + table([['Ingredient','Amount'],['Strong flour','500 g'],['Water','350 g'],['Active starter','100 g'],['Salt','10 g']]) +
      h('Day one') + steps(['Mix the flour and water, then leave it for an hour.','Work in the starter and the salt.','Fold the dough every half hour, four times.','Let it rise until it looks airy.']) + h('Day two') + steps(['Shape it straight from the fridge.','Heat a heavy pot in the oven at 240°C.','Bake for 25 minutes with the lid on.','Take the lid off and bake for 20 minutes more.']) +
      '<p class="box-note">Wait an hour before cutting it. The inside is still setting.</p><p>Write down what you did. The second loaf is where it gets good.</p>' },
  { slug:'sample-slow-kyoto', title:'Kyoto before breakfast', format:'essay', category:'travel', tags:['japan','cities'], image:'kyoto', alt:'A pagoda above an old street at dusk',
    description:'The most visited streets in the city are almost empty for one hour a day.',
    content:p('At half past five the lane below the pagoda belongs to a man with a broom. He nods. Behind him the shutters are still down and the sky is the colour of tea.','By nine this street will be a slow river of people. For now you can hear your own shoes.') + h('Walk first, plan later') + p('I had a list of temples. I saw two of them. The rest of the morning went to side streets, a bakery with four stools, and a cat that owned a bridge.') +
      gallery(['maples','Red maples above the city at sunset'],['fuji','Mount Fuji seen past a temple roof'],['kyoto','A pagoda above an old street at dusk']) + '<blockquote>Arrive early enough and even a famous place feels like something you found yourself.</blockquote>' + p('Get up once for it. You can sleep on the train.') },
  { slug:'sample-norway-winter-packing', title:'Packing light for a winter week in northern Norway', format:'article', category:'travel', tags:['norway','packing'], image:'aurora', alt:'Northern lights over a snowy field',
    description:'One bag, warm feet and room left for a second jumper.',
    content:p('Cold is easier to pack for than rain. Think in thin layers, keep one set dry, and spend your money on socks.') + h('The short list') + table([['Item','How many'],['Wool base layers','2'],['Thick socks','4 pairs'],['Fleece','1'],['Windproof shell','1'],['Gloves with liners','1 pair']]) +
      h('Seeing the lights') + p('Get away from town, let your eyes adjust for twenty minutes, and bring something hot to drink. Clear skies matter more than anything else.') + gallery(['aurora','Northern lights over a snowy field'],['peaks','Snowy peaks above the clouds']) + h('Leave at home') + p('Jeans, a heavy tripod you will not carry, and any plan that needs the weather to agree.') },
  { slug:'sample-news-winter-list', title:'What we are playing this winter', format:'news', category:'gaming', subject:'Cyberpunk 2077', tags:['winter'], image:'cars', alt:'Cars waiting at a junction at night',
    description:'A short list for long evenings, starting with a return to Night City.',
    content:p('The evenings are long, so we picked a few games worth sinking into. First on the list is another trip through Night City, this time on foot.','Tell us in the comments what you are playing.') },
  { slug:'sample-news-photo-week', title:'Photo week: send us your best view of the Continent', format:'news', category:'gaming', subject:'The Witcher 3: Wild Hunt', tags:['community'], image:'hills', alt:'Clouds over green hills',
    description:'Share a picture from your own journey and we will talk about our favourites.',
    content:p('Some of the best moments in a big game happen when you stop walking. This week we want to see yours.','Post a link to your picture in the comments and say where you were standing.') },
  { slug:'sample-top-10-games', title:'Ten games everyone should play at least once', format:'list', listOrder:'up', category:'gaming', tags:['top 10'], image:'neon', alt:'Tall signs glowing above a busy street',
    description:'Not the newest, and not the only great ones. Just ten that show how much a game can be.',
    content:p('Lists like this start arguments, and that is half the fun. We picked games that are easy to start, hard to forget and different from each other.') +
      entry('The Witcher 3: Wild Hunt','castle','A castle standing in morning fog','The best argument for side quests ever made. You come for the monsters and stay for the people who hired you.','<strong>Play it if</strong> you want one long story to live in for a month.') +
      entry('The Legend of Zelda: Breath of the Wild','hills','Clouds over green hills','It gives you a hill, a horizon and very little advice. Almost everything you can see, you can reach.') +
      entry('Red Dead Redemption 2','horse','A white horse galloping past trees','A slow western about the end of something. Its quiet rides are as good as its gunfights.') +
      entry('Elden Ring','valley','A river running through a misty valley','Hard, strange and generous. When one door is too much for you, there are ten others to try.') +
      entry('Cyberpunk 2077','alley','A narrow alley lit by neon signs','Night City is worth the visit on its own. After years of updates, the game around it finally matches.') +
      entry('Portal 2',null,null,'A puzzle game that explains itself without a lecture and is funny from start to finish. Short enough for a weekend.') +
      entry('Hades','retro','Old computers under pink light','Dying is part of the story here, so every failed run still moves something forward.') +
      entry('Stardew Valley','path','A sunlit path through tall trees','A small farm, a small town and the feeling that one more day will not hurt.') +
      entry('Disco Elysium','crossing','People crossing a street under bright screens','A detective story where the arguments happen inside your own head.') +
      entry('Tetris',null,null,'Seven shapes, one rule and nothing to learn. It will still be on this list in twenty years.') +
      h('Also worth a look:') + p('Hollow Knight, Outer Wilds, Celeste and Half-Life 2 all came close. Tell us in the comments which one we got wrong.') },
  { slug:'sample-cosy-games-countdown', title:'Five cosy games for a rainy weekend, counted down', format:'list', listOrder:'down', category:'gaming', tags:['cosy'], image:'forest', alt:'Light falling through a dark forest',
    description:'Low stakes, warm lights and nothing chasing you.',
    content:p('No timers, no leaderboards. Put the kettle on and start at five.') +
      entry('Unpacking','cups','Three people holding cups of coffee','You empty boxes and learn who somebody is from what they keep.') +
      entry('A Short Hike','peaks','Snowy peaks above the clouds','A mountain, a few friendly strangers and an afternoon.') +
      entry('Dorfromantik','maples','Red maples above the city at sunset','Lay one tile after another until there is a little countryside on your screen.') +
      entry('Spiritfarer','fuji','Mount Fuji seen past a temple roof','About saying goodbye, and kinder than that sounds.') +
      entry('Stardew Valley','path','A sunlit path through tall trees','The one we always come back to.') },
  { slug:'sample-desk-upgrades', title:'Four desk upgrades that are worth more than a new computer', format:'list', listOrder:'none', category:'technology', tags:['hardware'], image:'desk', alt:'A gaming computer beside a bright monitor',
    description:'Small changes you notice every day, in no particular order.',
    content:p('Before you replace the whole machine, look at the parts you touch.') +
      entry('A quiet keyboard','keys','A white keyboard on a wooden desk','You feel it all day and everyone nearby hears it. Try one before you buy.') +
      entry('A monitor arm',null,null,'It frees the desk and puts the screen where your neck wants it.') +
      entry('Better airflow','gpu','A graphics card on a dark surface','Clean fans and one good intake can do more for noise than a new cooler.') +
      entry('A controller that fits your hands',null,null,'Comfort beats features after the second hour.') },
];

const action = process.argv[2];
if (!['add','remove'].includes(action)) { console.error('Use add or remove.'); process.exit(1); }
mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);
await mongoose.connect(process.env.MONGO_URL, { serverSelectionTimeoutMS:10000 });
try {
  await loadSite();
  const owner = await User.findOne({ email:ownerEmail() });
  if (!owner) throw Error('Sign in to the site as the owner once first.');
  const mine = { userId:owner.id, tags:'sample', slug:{ $in:posts.map(post => post.slug) } };
  if (action === 'remove') {
    const ids = (await Post.find(mine).select('_id').lean()).map(post => post._id);
    await Comment.deleteMany({ postId:{ $in:ids.map(String) } });
    await Progress.deleteMany({ postId:{ $in:ids } });
    await Notice.deleteMany({ post:{ $in:ids } });
    const { deletedCount } = await Post.deleteMany({ ...mine, _id:{ $in:ids } });
    console.log('Removed ' + deletedCount + ' sample posts.');
  } else {
    let added = 0;
    for (const [index, { image, alt, tags, slug, content, ...post }] of posts.entries()) {
      if (await Post.exists({ $or:[{ slug }, { title:post.title }] })) { console.log('Skipped, already there: ' + slug); continue; }
      const body = { ...post, customSlug:slug, content:content + label, image:photo(image), imageAlt:alt, imageCredit:'Unsplash', imageColor:colors[image], tags:[...tags,'sample'], status:'published' };
      const saved = await new Promise((resolve, reject) => createpost({ body, user:{ id:owner.id, isAdmin:true, role:'admin', canPublish:true } },
        { status() { return this; }, json:resolve }, reject));
      // Spread the dates so the lists look natural.
      const publishedAt = new Date(Date.now() - (index * 31 + 1) * 3600000);
      await Post.updateOne({ _id:saved._id }, { $set:{ publishedAt } }, { timestamps:false });
      added++;
    }
    console.log('Added ' + added + ' sample posts.');
  }
} finally { await mongoose.disconnect(); }
