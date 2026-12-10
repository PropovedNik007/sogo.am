/** @type {import('@sveltejs/kit/hooks').Handle} */
export const handle = ({ event, resolve }) => {
	// The homepage is usable as HTML. Let its artwork load before we fetch
	// hydration modules. The normal client entry still starts hydration.
	return resolve(event, {
		preload: ({ type }) => type === 'css' || (type === 'js' && event.route.id !== '/')
	});
};
