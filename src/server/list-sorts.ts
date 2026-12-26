import 'server-only';
import { savedSorts, type ListSort, type SavedSorts } from '@almash/kit/list';
import { rpc } from './db';

/** The sort this person chose for each list (0138); none when the database does not answer: a list then opens in its own order. */
export const sortsOf = async (staffId: string): Promise<SavedSorts> => savedSorts(await rpc<unknown>('list_sorts', { p_person: staffId }).catch(() => null));
export const saveSort = (staffId: string, list: string, sort: ListSort): Promise<unknown> => rpc('list_sort_save', { p_person: staffId, p_list: list, p_sort: sort });
