"""启动 FastAPI；数据库由 GYM_DB_* 环境变量指定并单独管理。"""
import os
import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path[:0]=[str(ROOT/'vendor'),str(ROOT)]
import uvicorn

if __name__=='__main__':
    uvicorn.run('api:app',host=os.getenv('HOST','0.0.0.0'),
                port=int(os.getenv('PORT','8765')),access_log=False)


