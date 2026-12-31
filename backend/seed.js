const { Pool } = require('pg');
const crypto = require('crypto');

const pool = new Pool({
  user: process.env.DB_USER || 'hnai',
  host: 'localhost',
  database: 'exam_db',
  password: '',
  port: 5432,
});

const oralQuestions = [
  // Exercise 1 Oral
  {
    part: 'Compréhension de l’oral',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous écoutez une conversation. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 1,
    question_text: 'Qu’est-ce que Célia va fêter ?',
    options: ['Son diplôme.', 'Son mariage.', 'Son anniversaire.'],
    correct_option: 2,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous écoutez une conversation. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 2,
    question_text: 'Il y aura seulement quelques amis à la fête parce que...',
    options: ['la maison est petite.', 'beaucoup ne sont pas disponibles.', 'Célia veut avoir le temps de discuter avec chacun.'],
    correct_option: 2,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous écoutez une conversation. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 3,
    question_text: 'Lilian va arriver un peu plus tard parce qu’il...',
    options: ['va manger chez ses parents.', 'doit s’occuper de ses enfants.', 'travaille une partie du week-end.'],
    correct_option: 2,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous écoutez une conversation. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 4,
    question_text: 'Lilian accepte de venir à la fête parce qu’il...',
    options: ['adore la montagne.', 'est très proche de Célia.', 'souhaite découvrir la région.'],
    correct_option: 1,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous écoutez une conversation. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 5,
    question_text: 'Le repas de la fête sera préparé par...',
    options: ['Célia.', 'tout le monde.', 'un restaurateur.'],
    correct_option: 1,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous écoutez une conversation. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 6,
    question_text: 'Pour sa fête, Célia espère...',
    options: ['qu’il fera beau.', 'qu’elle aura un beau cadeau.', 'que tous ses amis viendront.'],
    correct_option: 2,
    points: 1
  },
  // Exercise 2 Oral
  {
    part: 'Compréhension de l’oral',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 1,
    question_text: 'Grâce à Un regard pour toi, les personnes malvoyantes peuvent acheter leurs vêtements...',
    options: ['accompagnées par un bénévole.', 'dans des magasins spécialisés.', 'sur le site internet de l’association.'],
    correct_option: 0,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 2,
    question_text: 'Hayette trouve que les employés des magasins sont trop...',
    options: ['curieux.', 'occupés.', 'désagréables.'],
    correct_option: 1,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 3,
    question_text: 'Grâce à l’association, Hayette...',
    options: ['a de nouveaux amis.', 's’habille de manière différente.', 'dépense moins d’argent pour s’habiller.'],
    correct_option: 1,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 4,
    question_text: 'Les collègues d’Hayette...',
    options: ['lui donnent des conseils.', 'sont surpris par sa façon de s’habiller.', 'veulent savoir où elle trouve ses vêtements.'],
    correct_option: 2,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 5,
    question_text: 'Pour les malvoyants, les vêtements permettent de...',
    options: ['développer la confiance en soi.', 's’intégrer professionnellement.', 'discuter de la mode avec leurs amis.'],
    correct_option: 0,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 6,
    question_text: 'Quel appel lance Hayette ?',
    options: ['Elle a besoin de personnes pour l’aider.', 'Elle invite les malvoyants à la contacter.', 'Elle recherche un local pour l’association.'],
    correct_option: 0,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 7,
    question_text: 'Quand ils entrent dans l’association, les bénévoles doivent…',
    options: ['assister à une présentation de la responsable.', 'participer à une réunion avec d’autres membres.', 'avoir un rendez-vous téléphonique avec un malvoyant.'],
    correct_option: 1,
    points: 1.5
  },
  // Exercise 3 Oral
  {
    part: 'Compréhension de l’oral',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 1,
    question_text: 'La société Baluchon...',
    options: ['apporte des repas dans les entreprises.', 'propose des cours de cuisine aux salariés.', 'livre des produits dans les restaurations collectives.'],
    correct_option: 0,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 2,
    question_text: 'Selon François Dechy, le temps que les gens prennent pour manger...',
    options: ['diminue.', 'est stable.', 'augmente.'],
    correct_option: 0,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 3,
    question_text: 'Selon François Dechy, le moment du déjeuner est important pour...',
    options: ['mieux travailler.', 'rester en bonne santé.', 'rencontrer ses collègues.'],
    correct_option: 0,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 4,
    question_text: 'François Dechy veut proposer un service...',
    options: ['rapide.', 'biologique.', 'bon marché.'],
    correct_option: 1,
    points: 1
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 5,
    question_text: 'François Dechy travaille with...',
    options: ['de jeunes étudiants.', 'des personnes en difficulté.', 'des diplômés de la restauration.'],
    correct_option: 1,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 6,
    question_text: 'Baluchon est une entreprise qui propose aussi...',
    options: ['des formations professionnalisantes.', 'des rencontres with de grands cuisiniers.', 'des cours de lecture et de mathématiques.'],
    correct_option: 0,
    points: 1.5
  },
  {
    part: 'Compréhension de l’oral',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous écoutez la radio. Lisez les questions. Écoutez le document puis répondez.',
    question_number: 7,
    question_text: 'Quel est l’avantage de la cuisine prêtée par la mairie ? Elle est...',
    options: ['bien située.', 'très grande.', 'toute équipée.'],
    correct_option: 0,
    points: 1.5
  }
];

const writtenQuestions = [
  // Exercise 1 Written (Restaurant Matching)
  // document_text will contain the restaurant description
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous travaillez à Lyon. Vous devez organiser un repas d’affaires with des clients étrangers. Vous cherchez un restaurant qui correspond à vos critères :\n- cuisine de la région de Lyon ;\n- certains de vos clients ne mangent ni poisson, ni viande ;\n- endroit calme ;\n- service de qualité.',
    document_text: 'Au Balcon\nDepuis la salle panoramique de ce restaurant, la vue sur la ville de Lyon est magnifique. C’est le cadre idéal pour un dîner romantique, mais c’est aussi un endroit tranquille pour les repas d’affaires. La cuisine est classique et à base de produits régionaux. Le menu « tout légumes » est très apprécié des personnes qui ne mangent ni viande, ni poisson. Le menu « tradition » permet de goûter d’excellents produits, comme la truite saumonée, le gâteau de légumes ou le dessert au chocolat. Les serveurs sont mal organisés, c’est dommage.',
    question_number: 1,
    question_text: 'Au Balcon - Cuisine régionale',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: 'Vous travaillez à Lyon. Vous devez organiser un repas d’affaires with des clients étrangers...',
    document_text: 'Au Balcon\nDepuis la salle panoramique de ce restaurant, la vue sur la ville de Lyon est magnifique...',
    question_number: 2,
    question_text: 'Au Balcon - Menus sans viande ni poisson',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Au Balcon\n...',
    question_number: 3,
    question_text: 'Au Balcon - Lieu calme',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Au Balcon\n...',
    question_number: 4,
    question_text: 'Au Balcon - Service de qualité',
    options: ['OUI', 'NON'],
    correct_option: 1,
    points: 0.5
  },
  // Le Bonheur dans l’assiette
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Bonheur dans l’assiette\nDans cet établissement bien connu du centre de Lyon, on nous propose une cuisine gourmande pour un excellent rapport qualité-prix. C’est une très bonne adresse pour les amateurs de viande et de charcuterie. Si vous ne mangez que des légumes, ce restaurant n’est pas pour vous ! Le chef cuisine des spécialités de la région lyonnaise with des produits de saison. On passe un agréable moment dans ce restaurant même si l’ambiance animée est un peu trop bruyante. Un lieu plutôt réservé aux repas en famille ou entre amis. Les serveurs sont sympas et très attentionnés.',
    question_number: 5,
    question_text: 'Le Bonheur dans l’assiette - Cuisine régionale',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Bonheur dans l’assiette\n...',
    question_number: 6,
    question_text: 'Le Bonheur dans l’assiette - Menus sans viande ni poisson',
    options: ['OUI', 'NON'],
    correct_option: 1,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Bonheur dans l’assiette\n...',
    question_number: 7,
    question_text: 'Le Bonheur dans l’assiette - Lieu calme',
    options: ['OUI', 'NON'],
    correct_option: 1,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Bonheur dans l’assiette\n...',
    question_number: 8,
    question_text: 'Le Bonheur dans l’assiette - Service de qualité',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  // Le Lyon exotique
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Lyon exotique\nLa cuisine proposée par Luis, un jeune cuisinier brésilien, est authentique et 100 % faite maison. Deux types de plats sont proposés : des plats typiques de Lyon et des plats de son pays d’origine. Au menu : saucisson lyonnais mais aussi gratin de patates douces ou plats de légumes colorés. C’est délicieux de l’entrée jusqu’au dessert. En salle, les serveurs sont souriants mais peu efficaces. Si le soleil de Rio arrive jusqu’à Lyon, vous pourrez déguster votre repas en terrasse en écoutant de la samba. Un lieu un peu trop bruyant surtout en fin de semaine.',
    question_number: 9,
    question_text: 'Le Lyon exotique - Cuisine régionale',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Lyon exotique\n...',
    question_number: 10,
    question_text: 'Le Lyon exotique - Menus sans viande ni poisson',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Lyon exotique\n...',
    question_number: 11,
    question_text: 'Le Lyon exotique - Lieu calme',
    options: ['OUI', 'NON'],
    correct_option: 1,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Lyon exotique\n...',
    question_number: 12,
    question_text: 'Le Lyon exotique - Service de qualité',
    options: ['OUI', 'NON'],
    correct_option: 1,
    points: 0.5
  },
  // Le Piano
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Piano\nLes deux jeunes cuisiniers du Piano travaillent exclusivement with des produits frais. Vous pourrez découvrir leur cuisine gourmande et naturelle à travers les meilleures recettes lyonnaises. Le menu est imaginé chaque jour en fonction de ce que les chefs trouvent au marché de Lyon. Ils vous feront goûter, par exemple, du boudin noir aux pommes ou la célèbre saucisse de Lyon. Il n’y a cependant pas de plats de légumes à la carte. Le service est très professionnel, les serveurs savent conseiller les clients. Le restaurant possède un petit salon calme pour les réunions et les dîners privés.',
    question_number: 13,
    question_text: 'Le Piano - Cuisine régionale',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Piano\n...',
    question_number: 14,
    question_text: 'Le Piano - Menus sans viande ni poisson',
    options: ['OUI', 'NON'],
    correct_option: 1,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Piano\n...',
    question_number: 15,
    question_text: 'Le Piano - Lieu calme',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 1,
    exercise_title: 'EXERCICE 1',
    exercise_instructions: '...',
    document_text: 'Le Piano\n...',
    question_number: 16,
    question_text: 'Le Piano - Service de qualité',
    options: ['OUI', 'NON'],
    correct_option: 0,
    points: 0.5
  },
  // Exercise 2 Written (Bilingualism)
  {
    part: 'Compréhension des écrits',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: 'Vous lisez cet article sur Internet.',
    document_text: 'PARLER DEUX LANGUES EST-IL UN ATOUT OU UN HANDICAP POUR LES ENFANTS ?\nEn France, un enfant sur cinq naît dans un foyer bilingue. Il n’y a pas beaucoup de différences dans le développement du langage entre un enfant bilingue et un enfant monolingue. « À 24 mois, les enfants connaissent une cinquantaine de mots, souligne Barbara Abdelilah-Bauer, linguiste. Pour les enfants bilingues, ces mots sont partagés entre les deux langues. » Cette situation pourrait laisser croire qu’il y a un retard dans l’apprentissage d’une des deux langues, mais « quand on étudie le vocabulaire des enfants bilingues et monolingues à trois ans, on trouve le même nombre de mots, en moyenne. »\nChaque famille a sa propre expérience du bilinguisme. Ainsi, Johanna, qui est irlandaise et vit à Nantes, témoigne : « En France, si je parle anglais à mon fils, Mathias, il me répond plutôt en français. Ce n’est qu’en Irlande, là où vit ma famille, et au bout de quelques semaines, qu’il fait des phrases en anglais. Lorsqu’il m’arrive de me fâcher contre mon fils, j’utilise spontanément ma langue maternelle. Je regrette tout de suite après car j’ai peur qu’il associe la langue anglaise à quelque chose de désagréable. »\nIbsen est danois. Pour lui, parler sa langue maternelle with ses filles, c’est surtout transmettre quelque chose de la culture danoise. « Je leur apprends des chansons en danois et elles regardent aussi des dessins animés en danois. Mais dans leur vie quotidienne, comme à l’école ou with leurs copains, c’est clair, c’est le français qui l’emporte. Ce n’est vraiment pas simple de transmettre sa langue lorsqu’on n’est pas dans son pays d’origine ! »\nBarbara Abdelilah-Bauer évoque un autre point : « Encore aujourd’hui, certains pensent qu’un enfant élevé dans deux langues différentes réussit moins bien à l’école. » Ce qui est faux. De plus, les langues n’ont pas la même image dans la société. « Malheureusement, on voit souvent la capacité à parler anglais comme une force, mais pas forcément d’autres langues, regrette Barbara Abdelilah-Bauer. Je reçois par exemple des couples franco-espagnols qui n’ont qu’une envie : que leur enfant apprenne l’anglais. »',
    question_number: 1,
    question_text: 'Selon Barbara Abdelilah-Bauer, vers 3 ans, les enfants bilingues…',
    options: ['ont tendance à mélanger les deux langues.', 'apprennent plus rapidement des mots dans les deux langues.', 'possèdent autant de vocabulaire que les enfants monolingues.'],
    correct_option: 2,
    points: 1
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 2,
    question_text: 'En Irlande, le fils de Johanna a besoin de temps pour communiquer en anglais with sa famille.',
    options: ['Vrai', 'Faux'],
    correct_option: 0,
    points: 1
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 3,
    question_text: 'Johanna parle plus naturellement l’anglais quand elle est en colère contre son fils.',
    options: ['Vrai', 'Faux'],
    correct_option: 0,
    points: 1
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 4,
    question_text: 'Les filles d’Ibsen utilisent le danois quand elles...',
    options: ['discutent en famille.', 'jouent with leurs amis.', 'chantent directly with leur père.'],
    correct_option: 2,
    points: 1
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 5,
    question_text: 'Au quotidien, il est facile et naturel pour Ibsen de parler danois à ses filles.',
    options: ['Vrai', 'Faux'],
    correct_option: 1,
    points: 1
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 6,
    question_text: 'Certaines personnes pensent que les enfants bilingues… ont de moins bons résultats à l’école.',
    options: ['apprennent moins vite', 'ont de moins bons résultats', 'communiquent moins facilement'],
    correct_option: 1,
    points: 1.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 2,
    exercise_title: 'EXERCICE 2',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 7,
    question_text: 'Barbara Abdelilah-Bauer regrette que... la société donne trop d’importance à l’anglais.',
    options: ['l’enseignement des langues soit peu varié.', 'la société donne trop d’importance à l’anglais.', 'les enfants bilingues soient aussi peu accompagnés.'],
    correct_option: 1,
    points: 1.5
  },
  // Exercise 3 Written (Locations Saisonnières)
  {
    part: 'Compréhension des écrits',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: 'Vous lisez cet article dans un magazine.',
    document_text: 'L’IMPACT DES LOCATIONS SAISONNIÈRES SUR L’IMMOBILIER\nC’est un fait inquiétant qu’on constate dans toutes les capitales européennes : les touristes séjournent de plus en plus dans des appartements loués sur des sites internet. Laurent Lopez, directeur d’hôtel, est directement concerné : « notre chiffre d’affaire baisse de 10 % chaque année depuis 3 ans. » En parallèle, ce nouveau mode d’hébergement a provoqué une augmentation du prix du mètre carré. Ainsi, à Barcelone, le quartier historique se vide peu à peu de ses habitants qui, pour des raisons économiques, préfèrent déménager en banlieue. Aujourd’hui, le quartier ne compte plus que 15 624 résidents à l’année alors qu’ils étaient 27 470 en 2006.\nPar ailleurs, Yolande, qui habite à Paris, nous explique que son quotidien est devenu très difficile en raison des locations saisonnières : « Les arrivées et départs à n’importe quelle heure de la journée, les fêtes toute la nuit, les groupes de touristes qui envahissent le hall de l’immeuble with leurs valises… On ne se sent plus chez soi. Nous ne voulions pas d’ascenseur, mais un voisin qui loue son appartement en voulait absolument un pour attirer les touristes. Ça nous a donc coûté de l’argent, s’énerve-t-elle. J’ai été me plaindre à la mairie mais ça n’a servi à rien ! »\nLe marché de la location saisonnière peut rapporter beaucoup d’argent : en moyenne 350 € supplémentaires par mois pour les propriétaires de logements loués sur les sites internet de locations saisonnières à Amsterdam. Dans cette ville, tout comme à Paris et Londres, les autorités ont déjà décidé de mettre en place des règles pour limiter la durée de location. Les sites internet de locations saisonnières protestent et affirment que les problèmes de logement existaient déjà avant leur arrivée.\nPour les habitants des quartiers historiques, la vie n’est plus la même : les rues pleines de touristes perdent peu à peu leurs magasins de quartier. Fini les boutiques d’autrefois, adieu les voisins qu’on connaît bien. Maintenant, les rues se remplissent de restaurants chics, de boutiques de souvenirs et de valises à roulettes.',
    question_number: 1,
    question_text: 'En Europe, les réservations dans les hôtels ont fortement augmenté.',
    options: ['Vrai', 'Faux'],
    correct_option: 1,
    points: 1
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 2,
    question_text: 'À Barcelone, les habitants quittent le centre-ville car les logements sont trop...',
    options: ['chers.', 'petits.', 'bruyants.'],
    correct_option: 0,
    points: 1.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 3,
    question_text: 'Yolande trouve que les locations saisonnières...',
    options: ['donnent une mauvaise image de la ville.', 'ne lui rapportent pas suffisamment d’argent.', 'provoquent trop de passage dans son immeuble.'],
    correct_option: 2,
    points: 1.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 4,
    question_text: 'Pour quelle raison Yolande est-elle en colère ? Parce que…',
    options: ['les touristes ne la saluent pas.', 'les dépenses de l’immeuble ont augmenté.', 'la mairie autorise trop de locations saisonnières.'],
    correct_option: 1,
    points: 1.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 5,
    question_text: 'D’après les sites internet de locations saisonnières, les difficultés à se loger en centre-ville ne sont pas nouvelles.',
    options: ['Vrai', 'Faux'],
    correct_option: 0,
    points: 1
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 6,
    question_text: 'Les habitants des centres-villes regrettent…',
    options: ['l’absence de solidarité des voisins.', 'le manque d’éducation des touristes.', 'la disparition des commerces de proximité.'],
    correct_option: 2,
    points: 1.5
  },
  {
    part: 'Compréhension des écrits',
    exercise_number: 3,
    exercise_title: 'EXERCICE 3',
    exercise_instructions: '...',
    document_text: '...',
    question_number: 7,
    question_text: 'En séjournant dans les centres-villes, les touristes ont accès à une vie de quartier traditionnelle.',
    options: ['Vrai', 'Faux'],
    correct_option: 1,
    points: 1
  }
];

const productionQuestions = [
  {
    part: 'Production écrite',
    exercise_number: 1,
    exercise_title: 'PRODUCTION ÉCRITE',
    exercise_instructions: 'Vous recevez ce mail de Louisa, une amie française. Vous lui répondez en lui donnant votre opinion et en partageant vos expériences (160 mots minimum).',
    document_text: 'De: Louisa\nObjet: Vivre en ville ou à la campagne ?\n\nSalut ! J\'espère que tu vas bien. \n\nJ\'hésite beaucoup en ce moment : je vis à la campagne mais je me demande si je ne devrais pas m\'installer en plein centre-ville pour être plus proche de tout (travail, sorties, magasins). \n\nQu\'en penses-tu ? Tu as déjà vécu les deux ? Quels sont les avantages et les inconvénients selon toi ? Raconte-moi ton expérience !\n\nBisous,\nLouisa',
    question_number: 1,
    question_text: 'Rédigez votre réponse ci-dessous (minimum 160 mots).',
    options: [], 
    correct_option: null,
    points: 25,
    type: 'text'
  }
];

const oralProductionPlaceholder = [
  {
    part: 'Production orale',
    exercise_number: 1,
    exercise_title: 'PRODUCTION ORALE',
    exercise_instructions: 'Cette épreuve se déroule avec un examinateur. Elle comprend un entretien dirigé, un exercice en interaction et une expression d\'un point de vue.',
    document_text: 'L\'épreuve de production orale sera bientôt disponible ici. Pour l\'instant, veuillez vous préparer à parler de vous, de vos projets et de sujets d\'actualité.',
    question_number: 1,
    question_text: 'Préparez-vous à l\'entretien individuel.',
    options: [],
    correct_option: null,
    points: 25,
    type: 'interview'
  }
];

// ============================================================
// PRODUCTION ORALE - SUBJECT POOLS (DELF B1)
// ============================================================

// Exercice 2 - Interaction Situations (draw 2, candidate chooses 1)
// Sans préparation - Jeu de rôle
const interactionSubjects = [
  { 
    id: 'int1', 
    situation: "Vous êtes dans un magasin et vous voulez échanger un produit défectueux. L'examinateur joue le rôle du vendeur.",
    role_candidat: "Client mécontent",
    role_examinateur: "Vendeur"
  },
  { 
    id: 'int2', 
    situation: "Vous voulez convaincre un ami de partir en vacances avec vous dans un pays qu'il ne connaît pas. L'examinateur joue le rôle de l'ami.",
    role_candidat: "Ami enthousiaste",
    role_examinateur: "Ami hésitant"
  },
  { 
    id: 'int3', 
    situation: "Vous téléphonez à une agence de voyage pour modifier une réservation de vol. L'examinateur joue le rôle de l'agent.",
    role_candidat: "Client",
    role_examinateur: "Agent de voyage"
  },
  { 
    id: 'int4', 
    situation: "Vous discutez avec votre voisin d'un problème de bruit dans l'immeuble. L'examinateur joue le rôle du voisin.",
    role_candidat: "Voisin gêné",
    role_examinateur: "Voisin bruyant"
  },
  { 
    id: 'int5', 
    situation: "Vous êtes au restaurant et il y a un problème avec votre commande. L'examinateur joue le rôle du serveur.",
    role_candidat: "Client",
    role_examinateur: "Serveur"
  },
  { 
    id: 'int6', 
    situation: "Vous voulez emprunter la voiture d'un ami pour le week-end. L'examinateur joue le rôle de l'ami.",
    role_candidat: "Ami demandeur",
    role_examinateur: "Propriétaire de la voiture"
  },
];

// Exercice 3 - Expression d'un point de vue (draw 2, candidate chooses 1)
// Avec 10 minutes de préparation
const opinionSubjects = [
  { 
    id: 'op1', 
    title: "Le télétravail", 
    description: "De plus en plus d'entreprises permettent à leurs employés de travailler depuis chez eux. Quels sont, selon vous, les avantages et les inconvénients du télétravail ? Donnez des exemples.",
    source: "D'après un article de presse"
  },
  { 
    id: 'op2', 
    title: "Les réseaux sociaux", 
    description: "Les réseaux sociaux occupent une place importante dans notre vie quotidienne. Pensez-vous qu'ils ont plus d'avantages ou d'inconvénients ? Expliquez votre point de vue.",
    source: "D'après une étude récente"
  },
  { 
    id: 'op3', 
    title: "Vivre en ville ou à la campagne", 
    description: "Certaines personnes préfèrent vivre en ville, d'autres à la campagne. Quels sont les avantages et les inconvénients de chaque mode de vie ? Où préféreriez-vous vivre et pourquoi ?",
    source: "D'après un sondage"
  },
  { 
    id: 'op4', 
    title: "L'importance des langues étrangères", 
    description: "Dans le monde actuel, est-il important d'apprendre plusieurs langues étrangères ? Pourquoi ? Partagez votre expérience personnelle.",
    source: "D'après un rapport de l'UNESCO"
  },
  { 
    id: 'op5', 
    title: "Les voyages forment la jeunesse", 
    description: "On dit souvent que « les voyages forment la jeunesse ». Êtes-vous d'accord avec cette affirmation ? Quels sont les bénéfices des voyages selon vous ?",
    source: "D'après un proverbe populaire"
  },
  { 
    id: 'op6', 
    title: "La consommation responsable", 
    description: "De plus en plus de personnes essaient de consommer de manière plus responsable. Que pensez-vous de cette tendance ? Quelles actions concrètes peut-on faire ?",
    source: "D'après un magazine écologique"
  },
];

// Export for frontend use
module.exports = { interactionSubjects, opinionSubjects };

const questions = [...oralQuestions, ...writtenQuestions, ...productionQuestions, ...oralProductionPlaceholder];

const bcrypt = require('bcryptjs');

async function seed() {
  try {
    // Drop tables in correct order (due to foreign key constraints)
    await pool.query('DROP TABLE IF EXISTS exam_results');
    await pool.query('DROP TABLE IF EXISTS exam_attempts');
    await pool.query('DROP TABLE IF EXISTS exam_requests');
    await pool.query('DROP TABLE IF EXISTS exam_assignments');
    await pool.query('DROP TABLE IF EXISTS exam_content');
    await pool.query('DROP TABLE IF EXISTS exams');
    await pool.query('DROP TABLE IF EXISTS users');
    await pool.query('DROP TABLE IF EXISTS questions');

    // Create questions table
    await pool.query(`
      CREATE TABLE questions (
        id SERIAL PRIMARY KEY,
        part TEXT,
        exercise_number INT,
        exercise_title TEXT,
        exercise_instructions TEXT,
        document_text TEXT,
        question_number INT,
        question_text TEXT,
        options JSONB,
        correct_option INT,
        points FLOAT,
        type TEXT DEFAULT 'radio'
      )
    `);

    // Create users table for authentication
    await pool.query(`
      CREATE TABLE users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'candidate')),
        name VARCHAR(255),
        mobile VARCHAR(20),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create exams catalog table (NEW - master list of all exam types)
    await pool.query(`
      CREATE TABLE exams (
        id VARCHAR(50) PRIMARY KEY,
        level VARCHAR(10) NOT NULL,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        status VARCHAR(20) DEFAULT 'inactive' CHECK (status IN ('active', 'inactive', 'draft')),
        question_set_ref VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create exam_assignments table (modified to reference exams table)
    await pool.query(`
      CREATE TABLE exam_assignments (
        id SERIAL PRIMARY KEY,
        candidate_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        exam_id VARCHAR(50) REFERENCES exams(id),
        exam_type VARCHAR(50) DEFAULT 'delf-b1',
        assigned_by INTEGER REFERENCES users(id),
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'aborted')),
        results_published BOOLEAN DEFAULT FALSE,
        publish_results_immediately BOOLEAN DEFAULT FALSE,
        resumed_from_assignment_id INTEGER REFERENCES exam_assignments(id),
        assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        completed_at TIMESTAMP
      )
    `);

    // Create exam_requests table (NEW - candidate requests for exams)
    await pool.query(`
      CREATE TABLE exam_requests (
        id SERIAL PRIMARY KEY,
        candidate_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        exam_id VARCHAR(50) REFERENCES exams(id),
        status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
        request_type VARCHAR(20) DEFAULT 'new' CHECK (request_type IN ('new', 'reassignment')),
        reassignment_reason TEXT,
        original_attempt_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        resolved_at TIMESTAMP,
        resolved_by INTEGER REFERENCES users(id),
        notes TEXT
      )
    `);

    // Create exam_attempts table (NEW - security-critical exam session tracking)
    await pool.query(`
      CREATE TABLE exam_attempts (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) NOT NULL,
        assignment_id INTEGER REFERENCES exam_assignments(id) NOT NULL,
        session_id VARCHAR(255) NOT NULL,
        start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        end_time TIMESTAMP,
        status VARCHAR(20) DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'aborted')),
        abort_reason VARCHAR(100),
        client_fingerprint TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create indexes for performance
    await pool.query('CREATE INDEX idx_attempts_user ON exam_attempts(user_id)');
    await pool.query('CREATE INDEX idx_attempts_session ON exam_attempts(session_id)');
    await pool.query('CREATE INDEX idx_attempts_assignment ON exam_attempts(assignment_id)');
    await pool.query('CREATE INDEX idx_requests_status ON exam_requests(status)');
    await pool.query('CREATE INDEX idx_requests_candidate ON exam_requests(candidate_id)');
    await pool.query('CREATE INDEX idx_assignments_candidate ON exam_assignments(candidate_id)');

    // Create exam_results table
    await pool.query(`
      CREATE TABLE exam_results (
        id SERIAL PRIMARY KEY,
        assignment_id INTEGER REFERENCES exam_assignments(id) ON DELETE CASCADE,
        answers JSONB,
        score FLOAT,
        total_points FLOAT,
        ai_evaluations JSONB,
        is_resumed BOOLEAN DEFAULT FALSE,
        submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Seed questions
    for (const q of questions) {
      await pool.query(
        'INSERT INTO questions (part, exercise_number, exercise_title, exercise_instructions, document_text, question_number, question_text, options, correct_option, points, type) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
        [q.part, q.exercise_number, q.exercise_title, q.exercise_instructions, q.document_text || '', q.question_number, q.question_text, JSON.stringify(q.options), q.correct_option, q.points, q.type || 'radio']
      );
    }

    // Create exam_content table (links exams to audio files)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS exam_content (
        id SERIAL PRIMARY KEY,
        exam_id VARCHAR(50) REFERENCES exams(id),
        content_type VARCHAR(50) NOT NULL,
        filename VARCHAR(255) NOT NULL,
        original_filename VARCHAR(255),
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Seed exam catalog (DELF A1-B2, DALF C1-C2) - A1, A2, B1, B2 now active
    const examCatalog = [
      { id: 'delf-a1', level: 'A1', name: 'DELF A1', description: 'Niveau élémentaire', status: 'active' },
      { id: 'delf-a2', level: 'A2', name: 'DELF A2', description: 'Niveau élémentaire', status: 'active' },
      { id: 'delf-b1', level: 'B1', name: 'DELF B1', description: 'Niveau indépendant', status: 'active' },
      { id: 'delf-b2', level: 'B2', name: 'DELF B2', description: 'Niveau indépendant', status: 'active' },
      { id: 'dalf-c1', level: 'C1', name: 'DALF C1', description: 'Niveau expérimenté', status: 'inactive' },
      { id: 'dalf-c2', level: 'C2', name: 'DALF C2', description: 'Niveau expérimenté', status: 'inactive' }
    ];

    for (const exam of examCatalog) {
      await pool.query(
        'INSERT INTO exams (id, level, name, description, status) VALUES ($1, $2, $3, $4, $5)',
        [exam.id, exam.level, exam.name, exam.description, exam.status]
      );
    }

    // Seed exam content references (audio files)
    const examContent = [
      { exam_id: 'delf-a1', content_type: 'audio', filename: 'delf-dalf-a1-tp-demo-complet.mp3', description: 'Audio complet DELF A1' },
      { exam_id: 'delf-a2', content_type: 'audio', filename: 'delf-a2-tp-coll-exemple2-integral.mp3', description: 'Audio complet DELF A2' },
      { exam_id: 'delf-b2', content_type: 'audio', filename: 'delf-b2-tp-coll-exemple1-integral.mp3', description: 'Audio complet DELF B2' }
    ];

    for (const content of examContent) {
      await pool.query(
        'INSERT INTO exam_content (exam_id, content_type, filename, description) VALUES ($1, $2, $3, $4)',
        [content.exam_id, content.content_type, content.filename, content.description]
      );
    }

    // Create default users (random passwords unless provided via environment)
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');
    const candidatePassword = process.env.SEED_CANDIDATE_PASSWORD || crypto.randomBytes(12).toString('base64url');
    const adminPasswordHash = await bcrypt.hash(adminPassword, 10);
    const candidatePasswordHash = await bcrypt.hash(candidatePassword, 10);

    await pool.query(
      'INSERT INTO users (email, password_hash, role, name) VALUES ($1, $2, $3, $4)',
      ['admin@exam.com', adminPasswordHash, 'admin', 'Administrateur']
    );

    const candidateResult = await pool.query(
      'INSERT INTO users (email, password_hash, role, name) VALUES ($1, $2, $3, $4) RETURNING id',
      ['candidate@exam.com', candidatePasswordHash, 'candidate', 'Jean Dupont']
    );

    // Auto-assign DELF B1 exam to the default candidate (references exams table)
    await pool.query(
      'INSERT INTO exam_assignments (candidate_id, exam_id, exam_type, assigned_by, status) VALUES ($1, $2, $3, 1, $4)',
      [candidateResult.rows[0].id, 'delf-b1', 'delf-b1', 'pending']
    );

    console.log('✅ Database seeded successfully:');
    console.log('   - ' + questions.length + ' questions');
    console.log('   - 6 exam types (DELF A1-B2, DALF C1-C2) - A1, A2, B1, B2 active');
    console.log('   - 3 audio content files linked');
    console.log('   - 2 users:');
    console.log('     admin@exam.com / ' + (process.env.SEED_ADMIN_PASSWORD ? '(from SEED_ADMIN_PASSWORD)' : adminPassword));
    console.log('     candidate@exam.com / ' + (process.env.SEED_CANDIDATE_PASSWORD ? '(from SEED_CANDIDATE_PASSWORD)' : candidatePassword));
    console.log('   - 1 exam assignment for candidate');
    process.exit(0);
  } catch (err) {
    console.error('Error seeding database:', err);
    process.exit(1);
  }
}

seed();

