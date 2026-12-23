// How to read the transcription. Italian vowels already match it (u is u),
// Dutch ones do not, so Dutch readers get a key: before their first lesson,
// at the start of Alfabeto and in Profilo. Null where no guide is needed.
import { pick } from './i18n.js';

const row = (sign, sound) => `<li><b translate="no">${sign}</b><span>${sound}</span></li>`;

const GUIDE = {
  it: null,
  nl: {
    title: 'Zo lees je de transcriptie',
    html: `
      <p>Onder het Arabisch staat de uitspraak in Latijnse letters, zoals Syriërs zelf chatten. Sommige letters klinken anders dan in het Nederlands:</p>
      <ul class="guide-list" role="list">
        ${row('u', 'oe, zoals in «boek»')}
        ${row('i', 'ie, zoals in «fiets»; soms korter')}
        ${row('e', 'ee, zoals in «mee»; aan het eind korter')}
        ${row('y', 'j, zoals in «ja»')}
        ${row('j', 'zj, zoals de g in «garage»')}
        ${row('sh', 'sj, zoals in «sjaal»')}
        ${row('kh', 'harde ch, zoals in «lachen»')}
        ${row('gh', 'brouwende r, zoals in het Frans')}
        ${row('7', 'sterke h, diep uit de keel')}
        ${row('3', 'geknepen keelklank, bestaat niet in het Nederlands')}
        ${row('2', 'korte stop in de keel, zoals in «be-amen»')}
      </ul>
      <p class="note">Je vindt deze lijst terug in je profiel.</p>`,
  },
};

export const readingGuide = () => pick(GUIDE);
