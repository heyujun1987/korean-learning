export function element(tag, attributes, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes ?? {})) {
    if (value != null) node.setAttribute(name, value);
  }
  node.append(...children.filter(child => child != null));
  return node;
}

const hangul = /([\p{Script=Hangul}]+(?:[ /·\s]+[\p{Script=Hangul}]+)*)/gu;

export function mixed(text) {
  const fragment = document.createDocumentFragment();
  String(text).split(hangul).forEach((part, index) => {
    if (part) fragment.append(index % 2 ? element('span', { lang: 'ko' }, part) : part);
  });
  return fragment;
}

export function button(label, action, className = 'button') {
  const node = element('button', { type: 'button', class: className }, label);
  node.addEventListener('click', action);
  return node;
}

export function link(label, href, className) {
  return element('a', { href, class: className }, label);
}

export function heading(title, description) {
  return element('header', { class: 'page-heading' },
    element('h1', null, mixed(title)),
    description ? element('p', null, mixed(description)) : null);
}

export function lessonUrl(lessonId, sectionId, page = 1) {
  return '#/lesson/' + lessonId + (sectionId ? '/' + sectionId + (page > 1 ? '/' + page : '') : '');
}
