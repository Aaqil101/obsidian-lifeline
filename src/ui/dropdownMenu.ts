/**
 * One dropdown popup for the whole plugin. Unlike a native select or an
 * Obsidian Menu, it draws one joined card: rows that share the card's rounded
 * corners, with the active row marked by a tinted background and a left accent
 * bar. It is positioned under its trigger, closes on outside click, Escape,
 * scroll, or resize, and supports arrow-key navigation.
 */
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
		item.createSpan({ cls: 'lifeline-menu-item-label', text: option.label });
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
	activeMenu = { anchor: config.anchor, close };
	document.addEventListener('mousedown', onPointerDown, true);
	document.addEventListener('keydown', onKeyDown, true);
	window.addEventListener('resize', close);
	window.addEventListener('scroll', close, true);

	menu.setCssProps({ visibility: 'hidden' });
	const rect = config.anchor.getBoundingClientRect();
	menu.setCssProps({ '--lifeline-menu-min-width': `${Math.max(180, rect.width)}px` });
	const menuRect = menu.getBoundingClientRect();
	const gap = 4;
	const below = rect.bottom + gap;
	const above = rect.top - menuRect.height - gap;
	const top = below + menuRect.height <= window.innerHeight - 8 ? below : Math.max(8, above);
	const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
	menu.setCssProps({ left: `${left}px`, top: `${top}px`, visibility: '' });

	const focusTarget =
		menu.querySelector<HTMLButtonElement>('.lifeline-menu-item.is-active') ??
		menu.querySelector<HTMLButtonElement>('.lifeline-menu-item');
	focusTarget?.focus();
}
