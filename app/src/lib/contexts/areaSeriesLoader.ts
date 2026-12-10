import { createContext } from 'svelte';
import type { AreaSeriesLoader } from '$lib/client/createAreaSeriesLoader';

export const [getAreaSeriesLoaderContext, setAreaSeriesLoaderContext] =
	createContext<AreaSeriesLoader>();
