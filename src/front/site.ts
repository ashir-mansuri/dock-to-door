// The front page. Without script the page is complete and still.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Someone who has already started sees "Continue" on the buttons */
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-save]')) {
  try {
    if (localStorage.getItem(link.dataset.save ?? '') !== null) {
      link.textContent = link.dataset.continue ?? link.textContent;
    }
  } catch {
    // Storage is blocked: the button keeps its first text
  }
}

const menu = document.querySelector<HTMLButtonElement>('.nav button');
const main = document.querySelector('main');

function setMenu(open: boolean) {
  document.body.classList.toggle('open', open);
  menu?.setAttribute('aria-expanded', String(open));
  main?.toggleAttribute('inert', open);
}

menu?.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));

document.querySelector('.nav nav')?.addEventListener('click', () => setMenu(false));

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('open')) {
    setMenu(false);
    menu?.focus();
  }
});

/** Runs once for each element, when it comes into view */
function whenSeen(elements: Iterable<Element>, margin: string, show: (el: Element, order: number) => void) {
  const watcher = new IntersectionObserver(
    (entries) => {
      let order = 0;

      for (const entry of entries) {
        if (entry.isIntersecting) {
          show(entry.target, order);
          watcher.unobserve(entry.target);
          order += 1;
        }
      }
    },
    { rootMargin: margin },
  );

  for (const el of elements) {
    watcher.observe(el);
  }
}

// Sections below the first screen rise into place
const below = [...document.querySelectorAll('main section:not(.hero, .say) > .wrap')].filter((el) => el.getBoundingClientRect().top > window.innerHeight);

for (const el of below) {
  el.classList.add('pre');
}

whenSeen(below, '0px 0px -10% 0px', (el) => {
  el.classList.add('in');
  el.classList.remove('pre');
});

// The statement lights up word by word, in reading order
const say = document.querySelector('.say p');

if (say && !calm) {
  const words = say.textContent
    .trim()
    .split(/\s+/)
    .map((word) => Object.assign(document.createElement('span'), { textContent: word }));

  say.replaceChildren(...words.flatMap((word) => [word, ' ']));
  say.classList.add('dim');

  whenSeen(words, '0px 0px -30% 0px', (word, order) => {
    word.setAttribute('style', `transition-delay:${order * 60}ms`);
    word.classList.add('on');
  });
}

// The questions, once more in the form search engines read
const questions = [...document.querySelectorAll('.ask details')].map((d) => ({
  '@type': 'Question',
  name: d.querySelector('summary')?.textContent,
  acceptedAnswer: { '@type': 'Answer', text: d.querySelector('p')?.textContent },
}));

if (questions.length > 0) {
  const data = document.createElement('script');
  data.type = 'application/ld+json';
  data.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: questions });
  document.head.append(data);
}
