import {createRESTHandlers} from '@next-content-cms/next/rest';
import config from '../../../../../cms.config';
const handlers = createRESTHandlers(config);
export const {GET, HEAD, OPTIONS, POST, PUT, PATCH, DELETE} = handlers;
