import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/reviews: the website page, drawn natively (OpsPage). */
export const Reviews = ({ query }: ScreenProps) => <OpsPage name="reviews" query={query} />;
