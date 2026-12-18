import { GetObjectCommand, NoSuchKey, S3Client } from '@aws-sdk/client-s3';
import { env } from '$env/dynamic/private';

let client: S3Client | undefined;

// The client of the bucket that holds uploads and the image library
export function s3Client() {
	client ??= new S3Client({
		credentials: {
			accessKeyId: env.SCW_API_ACCESS_KEY ?? '',
			secretAccessKey: env.SCW_API_SECRET_KEY ?? ''
		},
		endpoint: env.S3_ENDPOINT ?? '',
		forcePathStyle: Boolean(env.S3_FORCE_PATH_STYLE),
		region: env.SCW_REGION
	});
	return client;
}

// The text of an object, or undefined where there is none
export async function readObject(key: string) {
	try {
		const response = await s3Client().send(
			new GetObjectCommand({ Bucket: env.S3_BUCKET_NAME, Key: key })
		);
		return await response.Body?.transformToString('utf-8');
	} catch (e) {
		if (e instanceof NoSuchKey) {
			return undefined;
		}
		throw e;
	}
}
