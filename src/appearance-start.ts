import { read, present } from './preferences';
import { watchLayout } from './interface-layout';
present(read());
watchLayout();
