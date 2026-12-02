import { fetchUtils } from 'react-admin';
import { stringify } from 'query-string';
import { adminSession } from './session';
import { API_BASE } from '../config';

const apiUrl = `${API_BASE}/api/admin`;

const httpClient = (url, options = {}) => {
  if (!options.headers) {
    options.headers = new Headers({ Accept: 'application/json' });
  }
  const token = adminSession.token();
  if (token) {
    options.headers.set('Authorization', `Bearer ${token}`);
  }
  return fetchUtils.fetchJson(url, options);
};

// Hàm Helper để map dữ liệu nhận được từ API về chuẩn React-Admin (luôn bắt buộc có trường 'id')
const mapResponseRecord = (resource, record) => {
  if (!record) return record;
  if (resource === 'products' && record.idProduct) {
    return { ...record, id: record.idProduct };
  }
  return { ...record, id: record.id || record.idProduct };
};

const dataProvider = {
  getList: (resource, params) => {
    const { page, perPage } = params.pagination;
    let { field, order } = params.sort;
    
    // Nếu UI yêu cầu sort theo 'id', chuyển thành 'idProduct' cho Prisma hiểu
    if (resource === 'products' && field === 'id') {
      field = 'idProduct';
    }

    const query = {
      _sort: field,
      _order: order,
      _start: (page - 1) * perPage,
      _end: page * perPage,
    };
    const url = `${apiUrl}/${resource}?${stringify(query)}`;

    return httpClient(url).then(({ headers, json }) => {
      const records = Array.isArray(json) ? json : [];
      return {
        data: records.map(item => mapResponseRecord(resource, item)),
        total: parseInt(headers.get('content-range')?.split('/')?.[1] || records.length, 10),
      };
    });
  },

  getOne: (resource, params) =>
    httpClient(`${apiUrl}/${resource}/${params.id}`).then(({ json }) => ({
      data: mapResponseRecord(resource, json),
    })),

  getMany: (resource, params) => {
    const query = { id: params.ids };
    const url = `${apiUrl}/${resource}?${stringify(query)}`;
    return httpClient(url).then(({ json }) => {
      const records = Array.isArray(json) ? json : [];
      return { 
        data: records.map(item => mapResponseRecord(resource, item)) 
      };
    });
  },

  update: (resource, params) => {
    // 🛠️ ĐÃ SỬA: Loại bỏ cả 'id' ảo và trường 'idProduct' gốc nếu có 
    // để tránh việc gửi 'idProduct' trong req.body lên, làm Prisma hiểu nhầm là bạn muốn cập nhật cả Khóa chính (Primary Key)
    const { id: _id, idProduct: _idProduct, ...dataToSend } = params.data;

    return httpClient(`${apiUrl}/${resource}/${params.id}`, {
      method: 'PUT',
      body: JSON.stringify(dataToSend), // Chỉ gửi các trường thay đổi (name, price, description, v.v...)
    }).then(({ json }) => ({
      data: mapResponseRecord(resource, json),
    }));
  },

  create: (resource, params) => {
    // 🛠️ ĐÃ SỬA: Đảm bảo khi tạo mới không gửi kèm id linh tinh lên backend
    const { id: _id, idProduct: _idProduct, ...dataToSend } = params.data;

    return httpClient(`${apiUrl}/${resource}`, {
      method: 'POST',
      body: JSON.stringify(dataToSend),
    }).then(({ json }) => ({
      data: mapResponseRecord(resource, json),
    }));
  },

  delete: (resource, params) =>
    httpClient(`${apiUrl}/${resource}/${params.id}`, {
      method: 'DELETE',
    }).then(({ json }) => ({
      // Phản hồi về cho giao diện biết chính xác bản ghi nào vừa bị loại bỏ khỏi danh sách (Array filter)
      data: { id: params.id, ...json },
    })),
};

export default dataProvider;