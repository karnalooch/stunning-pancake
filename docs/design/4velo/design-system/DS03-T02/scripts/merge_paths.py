import json,sys,glob
d={}
for f in sorted(glob.glob(sys.argv[1]+"/paths-*.json")): d.update(json.load(open(f)))
json.dump(d,open(sys.argv[2],"w")); print({k:len(v) for k,v in d.items()})
