import { cv } from '../content/cv.js';
import { CITY, COUNTRY_CODE, PROFILE, PROFILE_IMAGE, SITE_URL, absoluteUrl } from './site.js';

export const PERSON_ID = absoluteUrl('/#person');
export const PROFILE_DESCRIPTION = `${cv.name} is an AI engineer in ${CITY}, Austria, working on applied machine learning, computer vision, and multi-axis 3D printing software.`;

const alumniOf = cv.education
	.filter((entry) => entry.degree.startsWith('MSc') || entry.degree.startsWith('BSc'))
	.map((entry) => ({ '@type': 'CollegeOrUniversity', name: entry.school }));

// Abbreviations already covered by a long-form topic below.
const KNOWS_ABOUT_ALIASES = new Set(['NLP', 'LLMs', 'RAG']);

// Person + WebSite graph for search and answer engines; every fact comes
// from cv.js or the shared site constants.
export const siteSchema = {
	'@context': 'https://schema.org',
	'@graph': [
		{
			'@type': 'Person',
			'@id': PERSON_ID,
			name: cv.name,
			jobTitle: cv.headline,
			description: PROFILE_DESCRIPTION,
			worksFor: cv.experience
				.filter((entry) => entry.current)
				.map((entry) => ({ '@type': 'Organization', name: entry.org })),
			url: `${SITE_URL}/`,
			image: absoluteUrl(`/${PROFILE_IMAGE}`),
			email: `mailto:${PROFILE.email}`,
			address: {
				'@type': 'PostalAddress',
				addressLocality: CITY,
				addressCountry: COUNTRY_CODE
			},
			alumniOf,
			knowsAbout: [
				...new Set([
					'Machine Learning',
					'Computer Vision',
					'Deep Learning',
					'Natural Language Processing',
					'Large Language Models',
					'Retrieval-Augmented Generation',
					'Full-stack Development',
					'3D Printing',
					...Object.values(cv.skills)
						.flat()
						.filter((skill) => !KNOWS_ABOUT_ALIASES.has(skill))
				])
			],
			knowsLanguage: cv.languages.map((language) => ({
				'@type': 'Language',
				name: language.name
			})),
			award: cv.awards.map((award) => `${award.title} (${award.period})`),
			sameAs: [PROFILE.linkedin, PROFILE.github, PROFILE.telegram, PROFILE.medium]
		},
		{
			'@type': 'WebSite',
			'@id': `${SITE_URL}/#website`,
			url: `${SITE_URL}/`,
			name: cv.name,
			inLanguage: 'en',
			author: { '@id': PERSON_ID },
			publisher: { '@id': PERSON_ID }
		}
	]
};

export const profileSchema = {
	'@context': 'https://schema.org',
	'@graph': [
		{
			'@type': 'ProfilePage',
			'@id': absoluteUrl('/about#profile'),
			url: absoluteUrl('/about'),
			name: `About ${cv.name}`,
			mainEntity: { '@id': PERSON_ID },
			isPartOf: { '@id': absoluteUrl('/#website') },
			inLanguage: 'en'
		},
		...siteSchema['@graph'],
		...cv.publications.map((publication) => ({
			'@type': 'ScholarlyArticle',
			'@id': publication.url,
			url: publication.url,
			name: publication.title,
			headline: publication.title,
			datePublished: publication.year,
			pagination: publication.pages,
			identifier: { '@type': 'PropertyValue', propertyID: 'DOI', value: publication.doi },
			isPartOf: { '@type': 'Book', name: publication.venue },
			// Not sole-authored: the lead author first, the owner as co-author.
			author: [{ '@type': 'Person', name: publication.leadAuthor }, { '@id': PERSON_ID }],
			creditText: `${publication.leadAuthor} et al.`
		}))
	]
};
