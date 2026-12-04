/**
 * One dropdown popup for the whole plugin. The default shape joins the popup
 * to a rounded-rectangle trigger: flush under it, same width, touching corners
 * squared off. The pill shape keeps a pill trigger fully round and opens a
 * rounded popup just below it. The active row keeps a tinted background and a
 * checkmark, and the list scrolls inside the card when space is short.
 */
import { setIcon } from 'obsidian';

export interface DropdownOption<T extends string> {
	value: T;
	label: string;
}

export interface DropdownMenuConfig<T extends string> {
	anchor: HTMLElement;
	options: ReadonlyArray<DropdownOption<T>>;
	value: T;
	/** `joined` squares the touching corners. `pill` keeps both shapes round. */
	shape?: 'joined' | 'pill';
	onSelect: (value: T) => void;
}

interface ActiveMenu {
	anchor: HTMLElement;
	close: () => void;
}

let activeMenu: ActiveMenu | null = null;

export function openDropdownMenu<T extends string>(config: DropdownMenuConfig<T>): void {
	if (activeMenu?.anchor === config.anchor) {
		activeMenu.close();
		return;
	}
	activeMenu?.close();

	const doc = config.anchor.ownerDocument;
	const win = doc.defaultView ?? window;
	const pill = config.shape === 'pill';
	const menu = doc.body.createDiv({ cls: 'lifeline-menu' });
	if (pill) menu.classList.add('is-pill');
	menu.setAttribute('role', 'menu');
	const list = menu.createDiv({ cls: 'lifeline-menu-list' });

	for (const option of config.options) {
		const selected = option.value === config.value;
		const item = list.createEl('button', { cls: 'lifeline-menu-item' });
		item.type = 'button';
		item.setAttribute('role', 'menuitemradio');
		item.setAttribute('aria-checked', selected ? 'true' : 'false');
		if (selected) item.classList.add('is-active');
		const label = item.createSpan({ cls: 'lifeline-menu-item-label', text: option.label });
		label.setAttribute('title', option.label);
		if (selected) {
			const check = item.createSpan({ cls: 'lifeline-menu-item-check' });
			setIcon(check, 'check');
		}
		item.addEventListener('click', () => {
			close();
			if (!selected) config.onSelect(option.value);
		});
	}

	const close = (): void => {
		if (activeMenu?.close !== close) return;
		activeMenu = null;
		menu.remove();
		config.anchor.setAttribute('aria-expanded', 'false');
		config.anchor.classList.remove('lifeline-menu-open', 'lifeline-menu-open-up');
		doc.removeEventListener('mousedown', onPointerDown, true);
		doc.removeEventListener('keydown', onKeyDown, true);
		win.removeEventListener('resize', close);
		win.removeEventListener('scroll', close, true);
	};

	const onPointerDown = (event: MouseEvent): void => {
		const target = event.target as Node | null;
		if (target && (menu.contains(target) || config.anchor.contains(target))) return;
		close();
	};

	const onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape') {
			event.preventDefault();
			close();
			config.anchor.focus();
			return;
		}
		if (event.key === 'Tab') {
			close();
			return;
		}
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		event.preventDefault();
		const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('.lifeline-menu-item'));
		if (items.length === 0) return;
		const currentIndex = items.indexOf(doc.activeElement as HTMLButtonElement);
		const delta = event.key === 'ArrowDown' ? 1 : -1;
		const nextIndex =
			currentIndex < 0
				? delta > 0
					? 0
					: items.length - 1
				: (currentIndex + delta + items.length) % items.length;
		items[nextIndex]?.focus();
	};

	config.anchor.setAttribute('aria-expanded', 'true');
	if (!pill) config.anchor.classList.add('lifeline-menu-open');
	activeMenu = { anchor: config.anchor, close };
	doc.addEventListener('mousedown', onPointerDown, true);
	doc.addEventListener('keydown', onKeyDown, true);
	win.addEventListener('resize', close);
	win.addEventListener('scroll', close, true);

	const rect = config.anchor.getBoundingClientRect();
	menu.setCssProps({
		visibility: 'hidden',
		'--lifeline-menu-width': `${rect.width}px`,
		'--lifeline-menu-max-height': `${Math.min(360, Math.max(120, win.innerHeight - 24))}px`,
	});
	const initial = menu.getBoundingClientRect();
	const belowSpace = win.innerHeight - rect.bottom - 8;
	const aboveSpace = rect.top - 8;
	const openUp = initial.height > belowSpace && aboveSpace > belowSpace;
	const available = Math.max(120, openUp ? aboveSpace : belowSpace);
	menu.setCssProps({
		'--lifeline-menu-max-height': `${Math.min(360, available)}px`,
	});
	menu.classList.toggle('is-above', openUp);
	if (!pill) config.anchor.classList.toggle('lifeline-menu-open-up', openUp);

	const menuRect = menu.getBoundingClientRect();
	const gap = 4;
	const top = openUp
		? rect.top - menuRect.height - (pill ? gap : -1)
		: rect.bottom + (pill ? gap : -1);
	const left = Math.max(8, Math.min(rect.left, win.innerWidth - menuRect.width - 8));
	menu.setCssProps({ left: `${left}px`, top: `${top}px`, visibility: '' });

	const focusTarget =
		menu.querySelector<HTMLButtonElement>('.lifeline-menu-item.is-active') ??
		menu.querySelector<HTMLButtonElement>('.lifeline-menu-item');
	focusTarget?.focus();
}
