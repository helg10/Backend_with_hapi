const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const Hapi = require('@hapi/hapi');
const Inert = require('@hapi/inert');

const DATA_DIR = path.join(__dirname, 'data');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.jsonl');
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateContactPayload = (body) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return 'Тіло запиту має бути JSON-об’єктом.';
    }

    const { name, email, subject, message, rating } = body;

    if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 100) {
        return 'Ім’я обов’язкове та має містити від 1 до 100 символів.';
    }

    if (typeof email !== 'string' || email.trim().length > 254 || !EMAIL_REGEX.test(email.trim())) {
        return 'Потрібно вказати коректну електронну адресу.';
    }

    if (typeof subject !== 'string' || subject.trim().length === 0 || subject.trim().length > 150) {
        return 'Тема обов’язкова та має містити від 1 до 150 символів.';
    }

    if (typeof message !== 'string' || message.trim().length === 0 || message.trim().length > 2000) {
        return 'Повідомлення обов’язкове та має містити від 1 до 2000 символів.';
    }

    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        return 'Оцінка обов’язкова та має бути цілим числом від 1 до 5.';
    }

    return null;
};

const init = async () => {
    const server = Hapi.server({
        port: 3000,
        host: '0.0.0.0',
        routes: {
            files: {
                relativeTo: path.join(__dirname, 'public')
            }
        }
    });

    await server.register(Inert);

    // API-ендпоінт для форми зворотного зв'язку
    server.route({
        method: 'POST',
        path: '/api/contact',
        options: {
            payload: {
                maxBytes: 10240, // ~10 КБ
                parse: true,
                allow: 'application/json'
            }
        },
        handler: async (request, h) => {
            const validationError = validateContactPayload(request.payload);

            if (validationError) {
                return h.response({ ok: false, error: validationError }).code(400);
            }

            const { name, email, subject, message, rating } = request.payload;

            const record = {
                id: randomUUID(),
                createdAt: new Date().toISOString(),
                name: name.trim(),
                email: email.trim(),
                subject: subject.trim(),
                rating,
                message: message.trim()
            };

            try {
                await fs.mkdir(DATA_DIR, { recursive: true });
                await fs.appendFile(FEEDBACK_FILE, JSON.stringify(record) + '\n', 'utf8');

                return h
                    .response({
                        ok: true,
                        message: 'Успіх! Звернення збережено локально.',
                        id: record.id
                    })
                    .code(201);
            } catch (err) {
                console.error('Failed to save feedback:', err);
                return h
                    .response({
                        ok: false,
                        error: 'Внутрішня помилка сервера'
                    })
                    .code(500);
            }
        }
    });

    // Роздача статичних файлів із public/
    server.route({
        method: 'GET',
        path: '/{param*}',
        handler: {
            directory: {
                path: '.',
                index: true,
                redirectToSlash: true
            }
        }
    });

    await server.start();
    console.log(`Server running on ${server.info.uri}`);
};

process.on('unhandledRejection', (err) => {
    console.error(err);
    process.exit(1);
});

init();
