"""FastAPI Cloud 入口：云平台默认在项目根目录找 main.py 里的 app，这里转出 api.py 中已配置好的实例。"""
from api import app  # noqa: F401
