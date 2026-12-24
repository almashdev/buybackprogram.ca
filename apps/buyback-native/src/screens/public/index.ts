import type { ScreenComponent } from '../types';
import { Home } from './Home'; import { InfoPage } from './InfoPage'; import { Contact } from './Contact'; import { Blog } from './Blog'; import { Notes } from './Notes'; import { Guides } from './Guides'; import { Events } from './Events';
import { Devices } from './Devices'; import { Shop } from './Shop'; import { Buy } from './Buy'; import { Compare } from './Compare'; import { French } from './French'; import { Places } from './Places'; import { ModelPage } from './ModelPage';
import { TypePage } from './TypePage'; import { Business } from './Business'; import { CatchAll } from './CatchAll'; import { Search } from './Search'; import { SignIn } from './SignIn'; import { LiveChat } from './LiveChat';

/** Screen name (the file name in parity.json) to component, for the public part of the site. */
export const publicScreens: Record<string, ScreenComponent> = { Home, InfoPage, Contact, Blog, Notes, Guides, Events, Devices, Shop, Buy, Compare, French, Places, ModelPage, TypePage, Business, CatchAll, Search, SignIn, LiveChat };
