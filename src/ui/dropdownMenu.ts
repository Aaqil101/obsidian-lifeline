/**
 * One dropdown popup for the whole plugin. The popup is part of its trigger:
 * it opens flush under the button, matches its width, and squares off the
 * touching corners, so the trigger and the options read as one joined card.
 * The active row keeps a tinted background and a checkmark. The list scrolls
 * inside the card when it is taller than the space available.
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

	const menu = document.body.createDiv({ cls: 'lifeline-menu' });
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
		document.removeEventListener('mousedown', onPointerDown, true);
		document.removeEventListener('keydown', onKeyDown, true);
		window.removeEventListener('resize', close);
		window.removeEventListener('scroll', close, true);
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
		const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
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
	config.anchor.classList.add('lifeline-menu-open');
	activeMenu = { anchor: config.anchor, close };
	document.addEventListener('mousedown', onPointerDown, true);
	document.addEventListener('keydown', onKeyDown, true);
	window.addEventListener('resize', close);
	window.addEventListener('scroll', close, true);

	const rect = config.anchor.getBoundingClientRect();
	menu.setCssProps({
		visibility: 'hidden',
		'--lifeline-menu-width': `${rect.width}px`,
		'--lifeline-menu-max-height': `${Math.min(360, Math.max(120, window.innerHeight - 24))}px`,
	});
	const initial = menu.getBoundingClientRect();
	const belowSpace = window.innerHeight - rect.bottom - 8;
	const aboveSpace = rect.top - 8;
	const openUp = initial.height > belowSpace && aboveSpace > belowSpace;
	const available = Math.max(120, openUp ? aboveSpace : belowSpace);
	menu.setCssProps({
		'--lifeline-menu-max-height': `${Math.min(360, available)}px`,
	});
	menu.classList.toggle('is-above', openUp);
	config.anchor.classList.toggle('lifeline-menu-open-up', openUp);

	const menuRect = menu.getBoundingClientRect();
	const top = openUp ? rect.top - menuRect.height + 1 : rect.bottom - 1;
	const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
	menu.setCssProps({ left: `${left}px`, top: `${top}px`, visibility: '' });

	const focusTarget =
		menu.querySelector<HTMLButtonElement>('.lifeline-menu-item.is-active') ??
		menu.querySelector<HTMLButtonElement>('.lifeline-menu-item');
	focusTarget?.focus();
}
